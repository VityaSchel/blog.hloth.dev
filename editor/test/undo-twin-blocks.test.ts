import { expect, test } from "bun:test";
import { Transform } from "prosemirror-transform";
import { nodeHash } from "../src/mdx-doc/hash";
import { createBaseline, serializeDoc } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import { loaded, textPos } from "./doc-fixture";

const SOURCE =
	"Intro.\n\n\\[]\n\nOne day.\n\n\\[]\n\nI pack up. But we leave.\n\n\\[]\n\nEnd.\n";

test("undo after a save restores a block that matches another block", () => {
	const { baseline, doc } = loaded(SOURCE);
	const from = textPos(doc, "I pack") - 4;
	const to = textPos(doc, " we leave");
	const deleted = new Transform(doc).delete(from, to).doc;
	const saved = serializeLineage(
		{ doc: deleted, frontmatter: null, declarations: baseline.declarations },
		baseline,
	);
	expect(nodeHash(loaded(saved.source).doc)).toBe(nodeHash(deleted));
	const after = createBaseline(saved.source, saved.lineage);
	expect(serializeDoc(doc, after)).toBe(SOURCE);
});
