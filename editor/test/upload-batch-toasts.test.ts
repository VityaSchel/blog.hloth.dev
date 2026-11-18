import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { schema } from "../src/mdx-doc/schema";
import { callout, paragraph } from "./doc-fixture";
import {
	batchToasts,
	type Settled,
	type Sight,
} from "../src/media/batch-summary";
import { isOffScreen, VISIBLE_PX, type Box } from "../src/media/off-screen";
import { changedAt, landedAt } from "../src/media/landing";

const done: Settled["state"] = {
	phase: "done",
	result: { status: "ok", files: ["a.avif"], identifiers: ["a"] },
};

const failed: Settled["state"] = {
	phase: "failed",
	message: "macOS couldn't decode the file",
};

const member = (
	name: string,
	state: Settled["state"],
	type = "image/jpeg",
) => ({
	id: name,
	name,
	file: new File([""], name, { type }),
	state,
});

const sight = (landed: boolean, cards: string[] = []): Sight => ({
	landedOffScreen: () => landed,
	cardOffScreen: (id) => cards.includes(id),
});

const kinds = (members: Settled[], seen: Sight) =>
	batchToasts(members, seen).map((toast) =>
		toast.kind === "added"
			? `added ${toast.count} ${toast.noun} ${toast.name}`
			: `failed ${toast.member.name}`,
	);

describe("batch toasts: only when the card or the block is off screen (D10)", () => {
	test.each<[string, Settled[], Sight, string[]]>([
		["one image lands on screen", [member("a.jpg", done)], sight(false), []],
		[
			"one image lands off screen",
			[member("a.jpg", done)],
			sight(true),
			["added 1 image a.jpg"],
		],
		[
			"three images land off screen",
			["a.jpg", "b.jpg", "c.jpg"].map((name) => member(name, done)),
			sight(true),
			["added 3 image a.jpg"],
		],
		[
			"a video lands off screen",
			[member("clip.mov", done, "video/quicktime")],
			sight(true),
			["added 1 video clip.mov"],
		],
		["a failed card on screen", [member("x.heic", failed)], sight(true), []],
		[
			"a failed card off screen",
			[member("x.heic", failed)],
			sight(false, ["x.heic"]),
			["failed x.heic"],
		],
		[
			"each failed file off screen gets its own row",
			[
				member("x.heic", failed),
				member("a.jpg", done),
				member("y.heic", failed),
			],
			sight(false, ["x.heic", "y.heic"]),
			["failed x.heic", "failed y.heic"],
		],
		[
			"a canceled upload raises nothing",
			[member("a.jpg", { phase: "canceled" })],
			sight(true, ["a.jpg"]),
			[],
		],
	])("%s", (_, members, seen, expected) => {
		expect(kinds(members, seen)).toEqual(expected);
	});
});

describe("the off-screen rule", () => {
	const box = (top: number, height: number) => ({
		top,
		bottom: top + height,
		width: 600,
		height,
	});

	test.each<[string, Box, boolean]>([
		["fully inside the viewport", box(100, 300), false],
		["below the viewport", box(950, 300), true],
		["above the viewport", box(-400, 300), true],
		[
			`only ${VISIBLE_PX - 1} px showing at the bottom`,
			box(900 - VISIBLE_PX + 1, 300),
			true,
		],
		[`${VISIBLE_PX} px showing at the top`, box(-300 + VISIBLE_PX, 300), false],
		["a 20-px card fully inside", box(400, 20), false],
		["a card with no size", box(400, 0), true],
	])("%s → %p", (_, value, expected) => {
		expect(isOffScreen(value, 900)).toBe(expected);
	});
});

describe("where an upload landed", () => {
	const doc = schema.nodes.doc.create(null, [
		paragraph("one"),
		paragraph("two"),
	]);
	const state = EditorState.create({ doc });

	test("an insert lands at its start", () => {
		const tr = state.tr.insert(5, paragraph("new"));
		expect(changedAt(tr)).toBe(5);
	});

	test("a markup change lands at the node it changed", () => {
		const tr = state.tr.setNodeMarkup(5, schema.nodes.heading, { level: 2 });
		expect(changedAt(tr)).toBe(5);
	});

	test("a component placed after an earlier insert lands on the component", () => {
		const tr = state.tr
			.insert(0, paragraph("import"))
			.insert(13, callout(paragraph("c")));
		expect(changedAt(tr)).toBe(0);
		expect(landedAt(tr)).toBe(13);
	});

	test("a transaction without steps lands nowhere", () => {
		expect(changedAt(state.tr)).toBeUndefined();
	});
});
