import { describe, expect, test } from "bun:test";
import "./dom";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { relocated } from "../src/chrome/wrapper-edge";
import { paragraph } from "./doc-fixture";

const { nodes } = schema;
const item = (...children: PmNode[]) => nodes.listItem.create(null, children);
const bullets = (...items: PmNode[]) =>
	nodes.list.create({ ordered: false, start: null }, items);
const docOf = (...blocks: PmNode[]) => nodes.doc.create(null, blocks);

const apple = item(paragraph("Apple"));
const nested = bullets(apple, item(paragraph("Orange")));
const outer = bullets(item(paragraph("Fruit"), nested));
const original = docOf(paragraph("Xerum"), outer);

const positionOf = (doc: PmNode, target: PmNode) => {
	let found = -1;
	doc.descendants((node, pos) => {
		if (node === target && found < 0) found = pos;
		return found < 0;
	});
	return found;
};

const anchor = positionOf(original, apple);

describe("the resting handle follows its block", () => {
	test("an unchanged document keeps the anchor where it was", () => {
		expect(relocated(original, { pos: anchor, node: apple })).toBe(anchor);
	});

	test("text inserted above the block moves the anchor with it, not to the list", () => {
		const shifted = docOf(paragraph("QXerum"), outer);
		const pos = relocated(shifted, { pos: anchor, node: apple });
		expect(pos).toBe(anchor + 1);
		expect(shifted.nodeAt(pos!)).toBe(apple);
	});

	test("a block inserted above moves the anchor by its size", () => {
		const added = paragraph("uploaded");
		const shifted = docOf(added, paragraph("Xerum"), outer);
		expect(relocated(shifted, { pos: anchor, node: apple })).toBe(
			anchor + added.nodeSize,
		);
	});

	test("a removed or edited block gives no anchor", () => {
		const removed = docOf(
			paragraph("Xerum"),
			bullets(item(paragraph("Fruit"), bullets(item(paragraph("Orange"))))),
		);
		expect(relocated(removed, { pos: anchor, node: apple })).toBeNull();
		const edited = docOf(
			paragraph("Xerum"),
			bullets(
				item(
					paragraph("Fruit"),
					bullets(item(paragraph("Apples")), item(paragraph("Orange"))),
				),
			),
		);
		expect(relocated(edited, { pos: anchor, node: apple })).toBeNull();
	});

	test("a shared node instance resolves to the copy nearest the old position", () => {
		const twice = docOf(paragraph("Q"), paragraph("Xerum"), outer, outer);
		const pos = relocated(twice, { pos: anchor, node: apple });
		expect(pos).toBe(anchor + 3);
	});

	test("a document shrunk past the anchor finds the block or drops it", () => {
		const shrunk = docOf(bullets(apple));
		expect(relocated(shrunk, { pos: anchor, node: apple })).toBe(1);
		const emptied = docOf(paragraph("X"));
		expect(relocated(emptied, { pos: anchor, node: apple })).toBeNull();
	});
});
