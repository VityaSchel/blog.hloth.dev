import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { nodeHash } from "../src/mdx-doc/hash";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { loaded, typeAfter } from "./doc-fixture";

const DEFINED =
	"\n\nNote[^one] ref [ref].\n\n[^one]: A note.\n\n[ref]: https://ref.org\n";

const saved = (source: string, edit: (doc: PmNode) => PmNode) => {
	const { baseline, doc } = loaded(source);
	const next = edit(doc);
	const file = serializeDoc(next, baseline);
	expect(nodeHash(loaded(file).doc)).toBe(nodeHash(next));
	return file;
};

describe("a typed reference whose definition is elsewhere stays literal text", () => {
	test.each([
		["a paragraph", ""],
		["a heading", "## "],
		["a list item", "- "],
		["a quote", "> "],
		["a heading in a quote", "> ## "],
		["a heading in a list", "- ## "],
	])("%s", (_, lead) => {
		const source = `${lead}wordy *x* text${DEFINED}`;
		for (const [typed, written] of [
			["[ref]", "\\[ref\\]"],
			["[^one]", "\\[^one\\]"],
		])
			expect(saved(source, (doc) => typeAfter(doc, "wo", typed))).toBe(
				source.replace("wordy", `wo${written}rdy`),
			);
	});

	test("in a footnote", () => {
		const source = "Note[^one][^two].\n\n[^one]: A *note* here.\n\n[^two]: B\n";
		expect(saved(source, (doc) => typeAfter(doc, "no", "[^two]"))).toBe(
			source.replace("note", "no\\[^two\\]te"),
		);
	});
});
