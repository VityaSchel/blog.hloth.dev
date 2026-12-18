import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { schema } from "../src/mdx-doc/schema";
import { ADOPT_META, adoptDoc } from "../src/save/adopt";
import { caretState, paragraph } from "./doc-fixture";

const image = () =>
	schema.nodes.image.createChecked(
		{ name: "Image", attributes: [] },
		paragraph("cap"),
	);
const doc = (...texts: string[]) =>
	schema.nodes.doc.create(null, [
		paragraph(texts[0]),
		image(),
		paragraph(texts[1] ?? "last"),
	]);

describe("adopting an external document", () => {
	test("only the changed range is replaced and the caret elsewhere survives", () => {
		const state = caretState(doc("first", "last"), 2);
		const tr = adoptDoc(state, doc("first", "last edited in VS Code"))!;
		expect(tr.getMeta(ADOPT_META)).toBe(true);
		const next = state.apply(tr);
		expect(next.doc.textContent).toBe("firstcaplast edited in VS Code");
		expect(next.doc.eq(doc("first", "last edited in VS Code"))).toBe(true);
		expect(next.selection.from).toBe(2);
	});

	test("identical documents produce no transaction; structural changes still apply", () => {
		const state = EditorState.create({ doc: doc("a", "b") });
		expect(adoptDoc(state, doc("a", "b"))).toBeNull();
		const bigger = schema.nodes.doc.create(null, [
			paragraph("a"),
			paragraph("inserted"),
			image(),
			paragraph("b"),
		]);
		const next = state.apply(adoptDoc(state, bigger)!);
		expect(next.doc.eq(bigger)).toBe(true);
		const smaller = schema.nodes.doc.create(null, [paragraph("b")]);
		expect(state.apply(adoptDoc(state, smaller)!).doc.eq(smaller)).toBe(true);
	});
});
