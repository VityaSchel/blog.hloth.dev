import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { nodeHash } from "../src/mdx-doc/hash";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { loaded, textPos } from "./doc-fixture";

const typedAtStart = (doc: PmNode, needle: string, text: string) => {
	const at = textPos(doc, needle);
	const marks = doc.resolve(at + 1).marks();
	return new Transform(doc).insert(at, doc.type.schema.text(text, marks)).doc;
};

const saved = (source: string, needle: string, text: string) => {
	const { baseline, doc } = loaded(source);
	const next = typedAtStart(doc, needle, text);
	const file = serializeDoc(next, baseline);
	expect(nodeHash(loaded(file).doc)).toBe(nodeHash(next));
	return file;
};

const GPL =
	'<Callout icon="smarty">\n\tThrtant information.<Callout icon="gpl">**CHANGE MIT!!!**</Callout>\n\n\ttest\n</Callout>\n';

describe("typing at the start of a marked run keeps the run whole", () => {
	test.each([
		["an inline callout in a callout", GPL, "CHANGE", "new"],
		[
			"an inline callout",
			'Go <Callout icon="gpl">**CHANGE**</Callout> tail.\n',
			"CHANGE",
			"new",
		],
		["a kbd element", "Press <kbd>Ctrl</kbd> now.\n", "Ctrl", "x"],
		["an abbr element", 'An <abbr title="t">ABC</abbr> here.\n', "ABC", "x"],
		[
			"a link mid-sentence",
			"Go [link text](https://a.org) and tail.\n",
			"link text",
			"x",
		],
		["a link in a list", "- see [link](https://a.org) here\n", "link", "x"],
		["a link in a quote", "> see [link](https://a.org) here\n", "link", "x"],
		[
			"a link in a footnote",
			"T[^a].\n\n[^a]: see [link](https://a.org) here\n",
			"link",
			"x",
		],
		[
			"a link by reference",
			"Go [link][r] and tail.\n\n[r]: https://a.org\n",
			"link",
			"x",
		],
		["strong text", "Go **bold** and tail.\n", "bold", "x"],
	])("%s", (_, source, needle, text) => {
		const at = source.indexOf(needle);
		expect(saved(source, needle, text)).toBe(
			`${source.slice(0, at)}${text}${source.slice(at)}`,
		);
	});
});
