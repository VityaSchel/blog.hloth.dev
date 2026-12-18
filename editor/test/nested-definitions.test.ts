import { expect, test } from "bun:test";
import { Transform } from "prosemirror-transform";
import { schema } from "../src/mdx-doc/schema";
import { nodeHash } from "../src/mdx-doc/hash";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { loaded, textPos } from "./doc-fixture";

const CALLOUT =
	'<Callout icon="smarty">\n\tA *one*.\n\n\t[r]: https://r.org\n\n\tB *two* [r].\n\n\tC three.\n</Callout>\n';

test.each([
	["after a definition in a callout", CALLOUT, "C three"],
	["before a definition in a callout", CALLOUT, "one"],
	[
		"before a definition in a quote",
		"> alpha *one* [r]\n>\n> [r]: https://r.org\n",
		"alpha",
	],
	[
		"in a list item after one holding a definition",
		"- alpha *one*\n\n  [r]: https://r.org\n\n- beta [r]\n",
		"beta",
	],
])("typing %s keeps every other byte", (_, source, needle) => {
	const { baseline, doc } = loaded(source);
	const at = textPos(doc, needle);
	const marks = doc.resolve(at + 1).marks();
	const next = new Transform(doc).insert(at, schema.text("x", marks)).doc;
	const file = serializeDoc(next, baseline);
	expect(nodeHash(loaded(file).doc)).toBe(nodeHash(next));
	const offset = source.indexOf(needle);
	expect(file).toBe(`${source.slice(0, offset)}x${source.slice(offset)}`);
});
