import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection, type Command } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { anchorKind, blockDepth, frameOf } from "../src/chrome/block-scope";
import {
	deleteBlockAt,
	duplicateBlockAt,
	moveBlock,
} from "../src/chrome/blocks";
import { callout, find, paragraph, run } from "./doc-fixture";

const { nodes } = schema;
const item = (...children: PmNode[]) => nodes.listItem.create(null, children);
const list = (...items: PmNode[]) =>
	nodes.list.create({ ordered: false }, items);

const doc = nodes.doc.create(null, [
	list(
		item(
			paragraph("Fruit"),
			list(item(paragraph("Apple")), item(paragraph("Pear"))),
		),
	),
	nodes.blockquote.create(null, [
		paragraph("quote one"),
		paragraph("quote two"),
	]),
	callout(paragraph("slot one"), paragraph("slot two")),
	nodes.codeBlock.create(null, schema.text("code")),
	callout(paragraph("one line")),
]);

const posOf = (needle: string) =>
	find(doc, (node) => node.isTextblock && node.textContent === needle);

const owner = (needle: string) => {
	const $pos = doc.resolve(posOf(needle) + 1);
	const pos = $pos.before(blockDepth($pos));
	return {
		name: doc.nodeAt(pos)!.type.name,
		pos,
		frame: frameOf(doc.resolve(pos)),
	};
};

const apply = (command: Command) =>
	run(EditorState.create({ doc }), command).doc;

describe("block scope", () => {
	test("hover resolves to the innermost item, quote paragraph or slot paragraph", () => {
		expect(owner("Fruit").name).toBe("listItem");
		expect(owner("Apple").name).toBe("listItem");
		expect(owner("Apple").pos).not.toBe(owner("Fruit").pos);
		expect(owner("quote two").name).toBe("paragraph");
		expect(owner("slot one").name).toBe("paragraph");
	});

	test("items align to their list, quote and slot paragraphs to their container", () => {
		expect(doc.nodeAt(owner("Apple").frame)!.type.name).toBe("list");
		expect(owner("Apple").frame).toBeGreaterThan(owner("Fruit").frame);
		expect(doc.nodeAt(owner("quote two").frame)!.type.name).toBe("blockquote");
		expect(doc.nodeAt(owner("slot two").frame)!.type.name).toBe("callout");
		expect(owner("one line").name).toBe("paragraph");
		expect(owner("one line").frame).toBe(
			doc.content.size - doc.child(4).nodeSize,
		);
	});

	test("anchor kinds follow the block type", () => {
		expect(anchorKind(doc.nodeAt(owner("Fruit").pos)!)).toBe("line");
		expect(anchorKind(doc.child(2))).toBe("top");
		expect(anchorKind(doc.child(3))).toBe("top");
		expect(anchorKind(doc.child(4))).toBe("top");
		expect(anchorKind(nodes.thematicBreak.create())).toBe("middle");
	});

	test("menu commands act on the hovered block only", () => {
		const pear = owner("Pear").pos;
		expect(apply(deleteBlockAt(pear)).textContent).not.toContain("Pear");
		expect(apply(deleteBlockAt(pear)).child(0).textContent).toBe("FruitApple");
		const twice = apply(duplicateBlockAt(owner("quote two").pos));
		expect(twice.child(1).childCount).toBe(3);
		const moved = apply(moveBlock(-1, owner("slot two").pos));
		expect(moved.child(2).textContent).toBe("slot twoslot one");
		const state = EditorState.create({
			doc,
			selection: TextSelection.create(doc, posOf("Apple") + 1),
		});
		expect(moveBlock(-1)(state)).toBe(false);
	});
});
