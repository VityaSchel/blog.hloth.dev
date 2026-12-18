import { describe, expect, test } from "bun:test";
import { undo } from "prosemirror-history";
import { schema } from "../src/mdx-doc/schema";
import { serializeDoc } from "../src/mdx-doc/serialize";
import {
	footnoteText,
	footnotesIn,
	insertFootnote,
	setFootnoteText,
} from "../src/footnotes";
import { SOURCE, caretAfter, deleteNodeAt, loaded } from "./footnotes-fixture";
import { run } from "./doc-fixture";

describe("footnotes", () => {
	test("definitions are hoisted into one section at the end and round trip in place", () => {
		const { baseline, state } = loaded();
		expect(state.doc.childCount).toBe(3);
		expect(state.doc.lastChild!.type.name).toBe("footnotes");
		expect(state.doc.lastChild!.firstChild!.type.name).toBe(
			"footnoteDefinition",
		);
		expect([...footnotesIn(state.doc).definitions.keys()]).toEqual(["1"]);
		expect(serializeDoc(state.doc, baseline)).toBe(SOURCE);
	});

	test("editing a mid-file definition rewrites only its line, where it was", () => {
		const { baseline, state } = loaded();
		expect(footnoteText(state.doc, "1")).toBe("The talk at Gopherfest.");
		const next = run(
			state,
			setFootnoteText("1", "The talk at Gopherfest, 2015."),
		);
		expect(serializeDoc(next.doc, baseline)).toBe(
			`Quote[^1] here.\n\n[^1]: The *talk* at Gopherfest, 2015.\n\nAfter.\n`,
		);
		const renamed = run(
			next,
			setFootnoteText("1", "The keynote at Gopherfest, 2015."),
		);
		expect(serializeDoc(renamed.doc, baseline)).toBe(
			`Quote[^1] here.\n\n[^1]: The *keynote* at Gopherfest, 2015.\n\nAfter.\n`,
		);
	});

	test("a new line in the definition text splits it into paragraphs", () => {
		const { baseline, state } = loaded();
		const next = run(state, setFootnoteText("1", "One.\n\nTwo."));
		expect(footnoteText(next.doc, "1")).toBe("One.\n\nTwo.");
		expect(serializeDoc(next.doc, baseline)).toBe(
			`Quote[^1] here.\n\n[^1]: One.\n\n    Two.\n\nAfter.\n`,
		);
	});

	test("the definition text is read without the MDX parser", async () => {
		for (const file of ["../src/footnotes.ts", "../src/footnote-text.ts"]) {
			const code = await Bun.file(new URL(file, import.meta.url)).text();
			expect(code).not.toMatch(
				/processor|serialize|from-mdast["'/](?!footnotes)/,
			);
		}
	});

	test("inserting takes the next free label, appends it to the file and keeps the mid-file one", () => {
		const { baseline, state } = loaded();
		const inserted = run(caretAfter(state, "here"), insertFootnote);
		const { $from } = inserted.selection;
		expect($from.node(-1).type.name).toBe("footnoteDefinition");
		expect($from.node(-1).attrs.identifier).toBe("2");
		expect($from.node(-2).type.name).toBe("footnotes");
		const typed = inserted.apply(inserted.tr.insertText("Second."));
		expect(serializeDoc(typed.doc, baseline)).toBe(
			`Quote[^1] here[^2].\n\n[^1]: The *talk* at Gopherfest.\n\nAfter.\n\n[^2]: Second.\n`,
		);
	});

	test("deleting the last reference deletes its definition and the empty section, undo restores both", () => {
		const { baseline, state } = loaded();
		const [pos] = footnotesIn(state.doc).references.get("1")!;
		const removed = deleteNodeAt(state, pos);
		expect(footnotesIn(removed.doc).definitions.size).toBe(0);
		expect(removed.doc.lastChild!.type.name).not.toBe("footnotes");
		expect(serializeDoc(removed.doc, baseline)).toBe(`Quote here.\n\nAfter.\n`);
		const restored = run(removed, undo);
		expect(serializeDoc(restored.doc, baseline)).toBe(SOURCE);
	});

	test("deleting a definition removes its references", () => {
		const { baseline, state } = loaded();
		const [pos] = footnotesIn(state.doc).definitions.get("1")!;
		const removed = deleteNodeAt(state, pos);
		expect(footnotesIn(removed.doc).references.size).toBe(0);
		expect(serializeDoc(removed.doc, baseline)).toBe(`Quote here.\n\nAfter.\n`);
	});

	test("a reference with other uses keeps its definition", () => {
		const { state } = loaded(`A[^1] and B[^1].\n\n[^1]: Shared.\n`);
		const [pos] = footnotesIn(state.doc).references.get("1")!;
		const removed = deleteNodeAt(state, pos);
		expect(footnotesIn(removed.doc).definitions.get("1")).toHaveLength(1);
	});

	test("a reference renders as the site's sup > a", () => {
		const reference = schema.nodes.footnoteReference.create({
			identifier: "1",
			label: "1",
		});
		const spec = schema.nodes.footnoteReference.spec.toDOM!(reference);
		expect(JSON.stringify(spec)).toContain('["a",');
		expect((spec as unknown as unknown[])[0]).toBe("sup");
	});
});
