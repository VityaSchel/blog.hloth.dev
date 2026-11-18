import { describe, expect, test } from "bun:test";
import { schema } from "../src/mdx-doc/schema";
import { callout, paragraph } from "./doc-fixture";
import type { Node as PmNode } from "prosemirror-model";
import {
	caretBeside,
	edgesOf,
	pickSlot,
	type Direction,
} from "../src/plugins/upload-keys";

type Slot = { pos: number; name: string };

const flat = schema.nodes.doc.create(null, [
	paragraph("one"),
	paragraph("two"),
	paragraph("three"),
]);

const nested = schema.nodes.doc.create(null, [
	callout(paragraph("in"), paragraph("last")),
	paragraph("after"),
]);

const slots = (...positions: number[]) =>
	positions.map((pos, index) => ({ pos, name: `card ${index}` }));

describe("upload-keys: ↓ and ↑ into a card from the adjacent block", () => {
	test.each<[string, PmNode, number, Direction, number[]]>([
		["↓ at the end of one", flat, 2, 1, [5]],
		["↑ at the start of two", flat, 6, -1, [5]],
		["↓ in the callout's last paragraph", nested, 9, 1, [11, 12]],
		["↓ in the callout's first paragraph", nested, 3, 1, [5]],
		["↑ in the callout's first paragraph", nested, 3, -1, [1, 0]],
	])("%s", (_, doc, pos, direction, edges) => {
		expect(edgesOf(doc.resolve(pos), direction)).toEqual(edges);
	});

	test.each<[string, Direction, Slot[], string | undefined]>([
		[
			"↓ takes the first card at the nearest edge",
			1,
			slots(10, 5, 5),
			"card 1",
		],
		["↑ takes the last card at the nearest edge", -1, slots(5, 5), "card 1"],
		["a card two blocks away is not adjacent", 1, slots(10), undefined],
	])("%s", (_, direction, found, name) => {
		const edges = edgesOf(flat.resolve(2), 1);
		const reach = direction > 0 ? edges : edgesOf(flat.resolve(6), -1);
		expect(pickSlot(found, reach, direction)?.name).toBe(name);
	});

	test("leaving puts the caret at the end of the block before or the start of the block after", () => {
		expect(caretBeside(flat, 5, -1).head).toBe(4);
		expect(caretBeside(flat, 5, 1).head).toBe(6);
		expect(caretBeside(flat, 0, -1).head).toBe(1);
	});
});
