import { describe, expect, test } from "bun:test";
import {
	EditorState,
	TextSelection,
	type Transaction,
} from "prosemirror-state";
import { loaded, textPos } from "./doc-fixture";
import { nodeHash } from "../src/mdx-doc/hash";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { linkPaste } from "../src/chrome/paste-url";
import { smartTypography } from "../src/plugins/smart-typography";

const URL = "https://example.org/a_b?x=1&y=2";
const LINK = `[${URL}](${URL})`;

const edit = (source: string, change: (state: EditorState) => Transaction) => {
	const { baseline, doc } = loaded(source);
	const state = EditorState.create({ doc, plugins: [smartTypography()] });
	const next = state.applyTransaction(change(state)).state;
	const file = serializeDoc(next.doc, baseline);
	expect(nodeHash(loaded(file).doc)).toBe(nodeHash(next.doc));
	return file;
};

const pasted = (source: string, after: string, word: string) =>
	edit(source, (state) => {
		const at = textPos(state.doc, word) + after.length;
		const selection = TextSelection.create(state.doc, at);
		return linkPaste(state.apply(state.tr.setSelection(selection)), URL)!;
	});

const HARD =
	"A needless\\. *escape* and\\! two spaces  \nbefore a wordy text.\n";

const LIST = [
	"1.  First &amp; foremost",
	"2.  Second with *stars*\\",
	"    and a wordy break",
	"",
	"    - nested \\_item",
	"",
].join("\n");

const QUOTE = "> Quoted \\_text\n> over wordy lines\n>\n> second paragraph\n";

const NOTES = "Text[^a].\n\n[^a]: A *note* &lt;with&gt; wordy text\n";

describe("a link pasted into a paragraph changes no other byte", () => {
	test.each([
		["escapes and hard breaks", HARD],
		["a footnote reference", "A *note*[^n] and wordy text.\n\n[^n]: Note.\n"],
		["character references", "It&#39;s free &amp; a wordy text &lt;tag&gt;.\n"],
		["a list", LIST],
		["a quote", QUOTE],
		["a footnote's text", NOTES],
		["a JSX mark", "See <i>bash: lsb_release wordy text</i> here.\n"],
		["strong text", "See **some wordy text** and *more*.\n"],
		["smart quotes", 'See "some wordy text" -- and *more*.\n'],
		[
			"a list inside a callout",
			'<Callout icon="smarty">\n\tIntro.\n\n\t-   one &amp; wordy text\n\t-   two *stars*\n</Callout>\n',
		],
	])("%s", (_, source) => {
		expect(pasted(source, "wor", "wordy")).toBe(
			source.replace("wordy", `wor${LINK}dy`),
		);
	});

	test.each([
		["a link", "[wordy](https://a.org) tail *x*.\n", "[wordy]", LINK],
		["strong text", "**wordy** tail *x*.\n", "wordy", LINK],
	])("before %s at the start of the paragraph", (_, source, at, link) => {
		expect(pasted(source, "", "wordy")).toBe(source.replace(at, link + at));
	});

	test("after a space it is the bare URL where that reads back as the link", () => {
		expect(pasted("See , then \\_this\\_.\n", "See ", "See ")).toBe(
			`See ${URL}, then \\_this\\_.\n`,
		);
		expect(pasted("See this \\_word\\_.\n", "See ", "See ")).toBe(
			`See ${LINK}this \\_word\\_.\n`,
		);
	});
});

describe("deleting a whole link leaves nothing of it behind", () => {
	test.each([
		["at the start", "[link](https://a.org) and *tail*\n"],
		["in the middle", "Some *text* [link](https://a.org) and tail\n"],
		["by reference", "Some *text* [link][r] and tail\n\n[r]: https://a.org\n"],
	])("%s", (_, source) => {
		const file = edit(source, (state) => {
			const at = textPos(state.doc, "link");
			return state.tr.delete(at, at + "link".length);
		});
		expect(file.split("\n")[0]).not.toMatch(/[[\]]/);
		expect(file).toContain(source.includes("*tail*") ? "*tail*" : "*text*");
	});
});

test.each([
	["a paragraph", "Meet me!\n[matrix.to](https://matrix.to/#/@a:b.c)\n"],
	[
		"a caption",
		'<Image src="a.avif" alt="">\n\tMeet me!\n\t[matrix.to](https://matrix.to/#/@a:b.c)\n</Image>\n',
	],
])("deleting a link after a line break in %s keeps the break", (_, source) => {
	const file = edit(source, (state) => {
		const at = textPos(state.doc, "matrix.to");
		return state.tr.delete(at, at + "matrix.to".length);
	});
	expect(file).toBe(source.replace("[matrix.to]", "[]"));
});

test("emphasis inserted in a one-line component uses the post's marker", () => {
	const source = '<Callout icon="smarty">See *this* wordy\\. text</Callout>\n';
	const file = edit(source, ({ doc, schema, tr }) =>
		tr.insert(
			textPos(doc, "wordy"),
			schema.text("new", [schema.marks.emphasis.create()]),
		),
	);
	expect(file).toBe(source.replace("wordy", "*new*wordy"));
});
