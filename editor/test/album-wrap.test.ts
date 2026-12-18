import { describe, expect, test } from "bun:test";
import { NodeSelection, type EditorState } from "prosemirror-state";
import {
	holdsMedia,
	mediaRun,
	WRAP_REASON,
	wrapIntoAlbum,
	wrapReason,
} from "../src/media/album-wrap";
import { blockMenuModel } from "../src/chrome/block-actions";
import { roundTrip, session } from "./album-items-fixture";
import { attempt } from "./doc-fixture";

const lines = (...rows: string[]) => rows.join("\n");

const ONE = '<Image src={one} alt="one" />';
const TWO = lines("<Image", "\tsrc={two}", '\talt="two"', "\tblur", "/>");
const VIDEO = lines(
	"<Video src={two} autoplay>",
	"\tA *video* caption",
	"</Video>",
);
const SOURCE = lines(
	'import one from "./one.avif";',
	"",
	"Intro.",
	"",
	ONE,
	"",
	'import two from "./two.avif";',
	"",
	TWO,
	"",
	VIDEO,
	"",
	"Outro.",
	"",
);

const indent = (text: string) =>
	text
		.split("\n")
		.map((line) => `\t${line}`)
		.join("\n");

const wrapped = (tag: string) =>
	lines(
		'import one from "./one.avif";',
		"",
		"Intro.",
		"",
		'import two from "./two.avif";',
		"",
		`<${tag}>`,
		indent(ONE),
		indent(TWO),
		indent(VIDEO),
		`</${tag}>`,
		"",
		"Outro.",
		"",
	);

const rangeOf = (state: EditorState, first: string, last: string) => {
	let from = -1;
	let to = -1;
	state.doc.forEach((node, offset) => {
		if (node.type.name === first && from < 0) from = offset;
		if (node.type.name === last) to = offset + node.nodeSize;
	});
	return { from, to };
};

describe("Turn into wraps several standalone media into one album", () => {
	test.each([
		["carousel", "Carousel"],
		["gallery", "Gallery"],
	] as const)(
		"%s keeps every item's bytes; ⌘Z restores the file",
		(kind, tag) => {
			const { state, baseline } = session(SOURCE);
			const range = rangeOf(state, "image", "video");
			const result = attempt(state, wrapIntoAlbum(range, kind));
			expect(result.handled).toBe(true);
			expect(result.state.selection).toBeInstanceOf(NodeSelection);
			expect(result.state.selection.from).toBe(range.from);
			const trip = roundTrip(result.state, baseline);
			expect(trip.after).toBe(wrapped(tag));
			expect(trip.quick).toBe(SOURCE);
			expect(trip.late).toBe(SOURCE);
			expect(trip.again).toBe(wrapped(tag));
		},
	);

	test("anything else in the range disables both choices with a reason", () => {
		const { state } = session(SOURCE);
		const mixed = rangeOf(state, "paragraph", "image");
		expect(holdsMedia(state, mixed)).toBe(true);
		expect(mediaRun(state, mixed)).toBeNull();
		expect(wrapReason(state, mixed)).toBe(WRAP_REASON);
		expect(attempt(state, wrapIntoAlbum(mixed, "carousel")).handled).toBe(
			false,
		);
		expect(wrapReason(state, rangeOf(state, "image", "video"))).toBeNull();
	});

	test("the range menu offers the album forms instead of text styles", () => {
		const { state } = session(SOURCE);
		const media = {
			kind: "range" as const,
			...rangeOf(state, "image", "video"),
		};
		const row = blockMenuModel(state, media).groups[1]![0]!;
		expect(row).toMatchObject({
			id: "block.form",
			enabled: true,
			submenu: "form",
		});
		const text = {
			kind: "range" as const,
			...rangeOf(state, "paragraph", "image"),
		};
		expect(blockMenuModel(state, text).groups[1]![0]!.id).toBe("block.form");
		const plain = lines("One.", "", "Two.", "");
		const words = session(plain).state;
		const prose = {
			kind: "range" as const,
			from: 0,
			to: words.doc.content.size,
		};
		expect(blockMenuModel(words, prose).groups[1]![0]!.id).toBe(
			"block.turnInto",
		);
	});
});
