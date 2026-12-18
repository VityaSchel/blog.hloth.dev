import { describe, expect, test } from "bun:test";
import { TextSelection, type EditorState } from "prosemirror-state";
import { schema } from "../src/mdx-doc/schema";
import { activeInlineStyle, setInlineStyle } from "../src/chrome/inline-styles";
import { insertables } from "../src/chrome/insertables";
import { caretState, paragraph, run } from "./doc-fixture";

const doc = schema.nodes.doc.create(null, [paragraph("press cmd k now")]);
const select = (from: number, to: number) => caretState(doc, from, to);
const apply = (state: EditorState, key: "code" | "mark" | "kbd" | null) =>
	run(state, setInlineStyle(key));

describe("inline styles", () => {
	test("code, highlight and key are exclusive and detected precisely", () => {
		const coded = apply(select(7, 12), "code");
		expect(activeInlineStyle(coded)?.key).toBe("code");
		const keyed = apply(coded, "kbd");
		expect(activeInlineStyle(keyed)?.key).toBe("kbd");
		expect(
			keyed.doc
				.child(0)
				.child(1)
				.marks.map((mark) => `${mark.type.name}:${mark.attrs.name ?? ""}`),
		).toEqual(["jsx:kbd"]);
		const cleared = apply(keyed, null);
		expect(activeInlineStyle(cleared)).toBeUndefined();
		expect(cleared.doc.child(0).childCount).toBe(1);
	});

	test("a highlight is not mistaken for a key and vice versa", () => {
		const marked = apply(select(1, 6), "mark");
		expect(activeInlineStyle(marked)?.key).toBe("mark");
		expect(
			activeInlineStyle(
				marked.apply(
					marked.tr.setSelection(TextSelection.create(marked.doc, 8, 10)),
				),
			),
		).toBeUndefined();
	});
});

describe("insert palette", () => {
	test("every block insertable produces a valid document", () => {
		for (const group of insertables)
			for (const item of group.items) {
				if (item.kind !== "block") continue;
				const node = item.create();
				expect(() => node.check()).not.toThrow();
				const next = select(3, 3).tr.insert(doc.content.size, node).doc;
				expect(() => next.check()).not.toThrow();
				expect(next.childCount).toBe(2);
			}
		expect(insertables.map((group) => group.label)).toEqual([
			"Media",
			"Blocks",
			"Text",
		]);
	});
});
