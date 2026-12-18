import { expect, test } from "bun:test";
import { Transform } from "prosemirror-transform";
import { nodeHash } from "../src/mdx-doc/hash";
import { createBaseline, serializeDoc } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import { loaded, textPos } from "./doc-fixture";

const NOTE = "[^c]:\n    Starts on the next line\n    and continues \\*here";

test.each([
	["at the end of the post", `Text[^c] again.\n\n${NOTE}\n`],
	["before more text", `Text[^c] again.\n\n${NOTE}\n\nTail.\n`],
])(
	"emptying a footnote whose text starts on the next line %s, then undo after the save, restores its bytes",
	(_, source) => {
		const { baseline, doc } = loaded(source);
		const at = textPos(doc, "Starts");
		const emptied = new Transform(doc).delete(
			at,
			at + doc.nodeAt(at)!.nodeSize,
		).doc;
		const saved = serializeLineage(
			{ doc: emptied, frontmatter: null, declarations: baseline.declarations },
			baseline,
		);
		expect(nodeHash(loaded(saved.source).doc)).toBe(nodeHash(emptied));
		expect(saved.source).toBe(source.replace(NOTE, "[^c]:"));
		expect(serializeDoc(doc, createBaseline(saved.source, saved.lineage))).toBe(
			source,
		);
	},
);

test("emptying a footnote whose text is on its first line removes only the text", () => {
	const source = "Text[^c] again.\n\n[^c]: Same line \\*here\n";
	const { baseline, doc } = loaded(source);
	const at = textPos(doc, "Same");
	const emptied = new Transform(doc).delete(
		at,
		at + doc.nodeAt(at)!.nodeSize,
	).doc;
	const file = serializeDoc(emptied, baseline);
	expect(nodeHash(loaded(file).doc)).toBe(nodeHash(emptied));
	expect(file).toBe(source.replace("Same line \\*here", ""));
});
