import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { travelsToHandle } from "../src/chrome/wrapper-edge";
import {
	turnWrapperInto,
	wrapperKey,
	wrapperTargets,
	type WrapperKey,
} from "../src/chrome/wrapper-commands";
import { attempt, paragraph } from "./doc-fixture";

const { nodes } = schema;
const item = (...children: PmNode[]) => nodes.listItem.create(null, children);
const list = (ordered: boolean, ...items: PmNode[]) =>
	nodes.list.create({ ordered, start: ordered ? 1 : null }, items);

const start = (...blocks: PmNode[]) =>
	EditorState.create({ schema, doc: nodes.doc.create(null, blocks) });

const turn = (state: EditorState, pos: number, key: WrapperKey) =>
	attempt(state, turnWrapperInto(pos, key));

const row = { top: 100, bottom: 124 };

describe("edge travel", () => {
	test("a short leftward step inside the hovered row keeps the item", () => {
		expect(travelsToHandle({ x: 330, y: 110 }, { x: 314, y: 111 }, row)).toBe(
			true,
		);
		expect(travelsToHandle({ x: 314, y: 110 }, { x: 314, y: 112 }, row)).toBe(
			true,
		);
	});

	test("a jump, a rightward move or leaving the row targets the wrapper", () => {
		expect(travelsToHandle({ x: 600, y: 110 }, { x: 310, y: 110 }, row)).toBe(
			false,
		);
		expect(travelsToHandle({ x: 300, y: 110 }, { x: 310, y: 110 }, row)).toBe(
			false,
		);
		expect(travelsToHandle({ x: 320, y: 120 }, { x: 310, y: 130 }, row)).toBe(
			false,
		);
		expect(travelsToHandle(null, { x: 310, y: 110 }, row)).toBe(false);
		expect(travelsToHandle({ x: 320, y: 110 }, { x: 310, y: 110 }, null)).toBe(
			false,
		);
	});
});

describe("wrapper menu", () => {
	const bullets = list(false, item(paragraph("one")), item(paragraph("two")));

	test("lists offer both list kinds and paragraphs, quotes offer paragraphs", () => {
		expect(wrapperTargets(bullets)).toEqual([
			"bulletList",
			"orderedList",
			"paragraphs",
		]);
		const quote = nodes.blockquote.create(null, [paragraph("q")]);
		expect(wrapperTargets(quote)).toEqual(["blockquote", "paragraphs"]);
		expect(wrapperKey(bullets)).toBe("bulletList");
		expect(wrapperKey(quote)).toBe("blockquote");
	});

	test("turning a whole list numbered keeps every item", () => {
		const {
			handled,
			state: { doc },
		} = turn(start(paragraph("before"), bullets), 8, "orderedList");
		expect(handled).toBe(true);
		const converted = doc.child(1);
		expect(converted.attrs.ordered).toBe(true);
		expect(converted.attrs.start).toBe(1);
		expect(converted.childCount).toBe(2);
	});

	test("paragraphs unwrap every item of the list and every quote child", () => {
		const nested = list(
			true,
			item(paragraph("one"), bullets),
			item(paragraph("two")),
		);
		const listed = turn(start(nested), 0, "paragraphs").state.doc;
		expect(listed.childCount).toBe(3);
		expect(listed.child(1).type).toBe(nodes.list);
		expect(listed.child(2).textContent).toBe("two");
		const quote = nodes.blockquote.create(null, [
			paragraph("a"),
			paragraph("b"),
		]);
		const quoted = turn(start(quote), 0, "paragraphs").state.doc;
		expect(quoted.childCount).toBe(2);
		expect(quoted.firstChild?.type).toBe(nodes.paragraph);
	});

	test("the current kind is not re-applied", () => {
		expect(turn(start(bullets), 0, "bulletList").handled).toBe(false);
	});
});
