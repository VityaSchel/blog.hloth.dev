import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import {
	FIRST,
	KEYED,
	LAST,
	MIXED,
	blockMenuModel,
} from "../src/chrome/block-actions";
import { entryById } from "../src/commands/registry";
import {
	block,
	doc,
	named,
	posOf,
	rows,
	state,
	texted,
} from "./block-actions-fixture";

const INSERT = ["block.insertBelow"];
const MOVES = ["block.duplicate", "block.moveUp", "block.moveDown"];
const DELETE = ["block.delete"];
const text = (middle: string[] = []) => [
	INSERT,
	["block.turnInto", ...middle, "block.insertAbove"],
	MOVES,
	DELETE,
];

const KINDS: [string, (node: PmNode) => boolean, string[][]][] = [
	[
		"first block (heading)",
		named("heading"),
		[
			INSERT,
			["block.turnInto", "block.insertAbove"],
			["block.duplicate", "block.moveUp:disabled", "block.moveDown"],
			DELETE,
		],
	],
	["paragraph", texted("paragraph", "A paragraph"), text()],
	[
		"list item (last in its list)",
		texted("listItem", "Two"),
		[
			INSERT,
			["block.turnInto", "block.insertAbove"],
			["block.duplicate", "block.moveUp", "block.moveDown:disabled"],
			DELETE,
		],
	],
	["quote", named("blockquote"), text()],
	["code", named("codeBlock"), text()],
	[
		"callout",
		named("Callout"),
		[INSERT, ["block.settings", "block.insertAbove"], MOVES, DELETE],
	],
	[
		"image",
		(node) => node.attrs.name === "Image",
		[
			INSERT,
			["block.form", "block.settings", "block.addCaption", "block.insertAbove"],
			MOVES,
			DELETE,
		],
	],
	[
		"carousel",
		named("Carousel"),
		[
			INSERT,
			["block.form", "block.settings", "block.addMedia", "block.insertAbove"],
			MOVES,
			DELETE,
		],
	],
	[
		"embed",
		named("Embed"),
		[
			INSERT,
			["block.settings", "block.addCaption", "block.insertAbove"],
			MOVES,
			DELETE,
		],
	],
	[
		"table",
		named("table"),
		[INSERT, ["block.headerRow", "block.insertAbove"], MOVES, DELETE],
	],
	[
		"footnote definition",
		named("footnoteDefinition"),
		[["block.goToReference"]],
	],
	[
		"last block",
		texted("paragraph", "The last"),
		[
			INSERT,
			["block.turnInto", "block.insertAbove"],
			["block.duplicate", "block.moveUp", "block.moveDown:disabled"],
			DELETE,
		],
	],
];

describe("block menu rows per block kind (chrome §5.3)", () => {
	for (const [kind, match, expected] of KINDS)
		test(kind, () => expect(block(match)).toEqual(expected));

	test("disabled moves explain why", () => {
		const first = blockMenuModel(state, {
			kind: "block",
			pos: posOf(named("heading")),
		});
		const last = blockMenuModel(state, {
			kind: "block",
			pos: posOf(texted("paragraph", "The last")),
		});
		expect(
			first.groups[2]!.find(({ id }) => id === "block.moveUp")?.reason,
		).toBe(FIRST);
		expect(
			last.groups[2]!.find(({ id }) => id === "block.moveDown")?.reason,
		).toBe(LAST);
	});

	test("Delete is never disabled", () => {
		for (const [, match] of KINDS.slice(0, -2).concat(KINDS.slice(-1)))
			expect(block(match).at(-1)).toEqual(DELETE);
	});
});

const rangeOf = (
	first: (node: PmNode) => boolean,
	last: (node: PmNode) => boolean,
) => {
	const from = posOf(first);
	const end = posOf(last);
	return { kind: "range" as const, from, to: end + doc.nodeAt(end)!.nodeSize };
};

describe("block menu rows for a range", () => {
	test("three text blocks: a label, Insert below first, and Delete 3 blocks", () => {
		const target = rangeOf(named("heading"), texted("paragraph", "Another"));
		const model = blockMenuModel(state, target);
		expect(model.label).toBe("3 blocks");
		expect(rows(target)).toEqual([
			INSERT,
			["block.turnInto"],
			["block.duplicate", "block.moveUp:disabled", "block.moveDown"],
			DELETE,
		]);
		expect(model.groups.at(-1)![0]!.label).toBe("Delete 3 blocks");
	});

	test("a mixed range keeps Turn into, disabled with a reason", () => {
		const target = rangeOf(texted("paragraph", "Another"), named("blockquote"));
		const turn = blockMenuModel(state, target).groups[1]![0]!;
		expect(turn).toMatchObject({
			id: "block.turnInto",
			enabled: false,
			reason: MIXED,
		});
	});
});

describe("block menu rows and the registry", () => {
	const all = KINDS.flatMap(([, match]) =>
		blockMenuModel(state, { kind: "block", pos: posOf(match) }).groups.flat(),
	);

	test("every keyed row is a registry command with keys, and none shows ↵", () => {
		for (const id of KEYED) {
			const entry = entryById(id);
			expect(entry?.keys.length, id).toBeGreaterThan(0);
			expect(entry!.keys[0]).not.toBe("Enter");
		}
		expect(
			all
				.filter((action) => action.keyed)
				.every((action) => KEYED.includes(action.id)),
		).toBe(true);
	});

	test("no row copies MDX (D10)", () => {
		expect(all.map(({ id }) => id as string)).not.toContain("block.copyMdx");
	});
});
