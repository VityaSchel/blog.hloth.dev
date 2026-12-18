import { describe, expect, test } from "bun:test";
import {
	EditorState,
	NodeSelection,
	TextSelection,
	type Transaction,
} from "prosemirror-state";
import {
	baseKeymap,
	chainCommands,
	deleteSelection,
	toggleMark,
} from "prosemirror-commands";
import { history, undo } from "prosemirror-history";
import { Fragment, Slice } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { carouselItemGuard } from "../src/plugins/carousel-item-guard";
import { isBlockSelection } from "../src/plugins/block-selection";
import { byName, find, loaded, textPos } from "./doc-fixture";

const post = (tag: string) =>
	[
		'import a from "./a.avif";',
		"",
		"Before text.",
		"",
		`<${tag}>`,
		'\t<Image src={a} alt="one">',
		"\t\tFirst caption",
		"\t</Image>",
		'\t<Image src={a} alt="two">',
		"\t\tSecond caption",
		"\t</Image>",
		`</${tag}>`,
		"",
		"After text.",
		"",
	].join("\n");

const open = (tag: string) => {
	const { baseline, doc } = loaded(post(tag));
	const state = EditorState.create({
		doc,
		plugins: [history(), carouselItemGuard()],
	});
	const at = (text: string) => textPos(doc, text) + 3;
	const written = (next: EditorState) => serializeDoc(next.doc, baseline);
	return { doc, state, at, written };
};

const applied = (state: EditorState, tr: Transaction) =>
	state.applyTransaction(tr).state;

const CROSSINGS: [string, string, string][] = [
	["from the paragraph above into the first item", "Before", "First"],
	["from the paragraph above into the last item", "Before", "Second"],
	["from the last item into the paragraph below", "Second", "After"],
	["from the paragraph below into the last item", "After", "Second"],
	["from the first item into the paragraph above", "First", "Before"],
	["from one item into the next", "First", "Second"],
	["from one item back into the one before", "Second", "First"],
];

const TAGS = ["Gallery", "Carousel"];

const CASES = TAGS.flatMap((tag) =>
	CROSSINGS.map((crossing) => [tag, ...crossing] as const),
);

describe.each(CASES)("%s: a selection %s", (tag, _, anchor, head) => {
	const start = () => {
		const { state, doc, at, ...rest } = open(tag);
		const selection = TextSelection.create(doc, at(anchor), at(head));
		const next = applied(state, state.tr.setSelection(selection));
		const ends = [at(anchor), at(head)].sort((a, b) => a - b);
		return { ...rest, state: next, from: ends[0]!, to: ends[1]! };
	};

	test("becomes whole blocks, never text", () => {
		const { state } = start();
		expect(state.selection).not.toBeInstanceOf(TextSelection);
		const album = state.selection instanceof NodeSelection;
		expect(album || isBlockSelection(state.selection)).toBe(true);
	});

	test("deleting it merges no caption, and ⌘Z restores the bytes", () => {
		const { state, written } = start();
		let deleted = state;
		deleteSelection(state, (tr) => (deleted = applied(state, tr)));
		const texts = deleted.doc.textBetween(0, deleted.doc.content.size, "|");
		for (const text of texts.split("|").filter(Boolean))
			expect(
				post(tag)
					.split("\n")
					.map((line) => line.trim()),
			).toContain(text);
		let undone = deleted;
		undo(deleted, (tr) => (undone = applied(deleted, tr)));
		expect(written(undone)).toBe(post(tag));
	});

	const paths: [
		string,
		(state: EditorState, from: number, to: number) => Transaction,
	][] = [
		["typing", ({ tr }, from, to) => tr.insertText("x", from, to)],
		["a deletion", ({ tr }, from, to) => tr.delete(from, to)],
		["a cut", ({ tr }, from, to) => tr.deleteRange(from, to)],
		[
			"a paste",
			({ tr }, from, to) =>
				tr.replace(from, to, new Slice(Fragment.from(schema.text("x")), 0, 0)),
		],
		[
			"a block drop",
			({ tr }, from, to) =>
				tr.replaceRangeWith(from, to, schema.nodes.thematicBreak.create()),
		],
	];

	test.each(paths)("%s across it changes no byte", (_name, path) => {
		const { state, written, from, to } = start();
		expect(written(applied(state, path(state, from, to)))).toBe(post(tag));
	});

	test("Enter across it splits no caption", () => {
		const { state, written } = start();
		let next = state;
		chainCommands(baseKeymap.Enter!)(
			state,
			(tr) => (next = applied(state, tr)),
		);
		expect(written(next)).toContain("First caption");
		expect(written(next)).toContain("Second caption");
	});
});

describe.each(TAGS)("%s: how such a selection is made", (tag) => {
	test.each([
		["above", "Before", "First caption"],
		["below", "After", "Second caption"],
	])(
		"⇧-click or ⇧-arrows from %s to between its items reach a caption",
		(_, from, caption) => {
			const { doc, at } = open(tag);
			const item = find(doc, byName("image"));
			const between = item + doc.nodeAt(item)!.nodeSize;
			const made = TextSelection.between(
				doc.resolve(at(from)),
				doc.resolve(between),
			);
			expect(made.$head.parent.textContent).toBe(caption);
		},
	);
});

describe.each(TAGS)("%s: what stays allowed", (tag) => {
	test("text from above to below takes the album whole", () => {
		const { doc, state, at, written } = open(tag);
		const selection = TextSelection.create(doc, at("Before"), at("After"));
		const next = applied(state, state.tr.setSelection(selection));
		expect(next.selection).toBeInstanceOf(TextSelection);
		expect(written(applied(next, next.tr.deleteSelection()))).toBe(
			"Befer text.\n",
		);
	});

	test("an item is removed with its caption", () => {
		const { doc, state, written } = open(tag);
		const item = find(doc, byName("image"));
		const tr = state.tr.delete(item, item + doc.nodeAt(item)!.nodeSize);
		expect(written(applied(state, tr))).not.toContain("First caption");
	});

	test("a change within one caption goes through", () => {
		const { state, at, written } = open(tag);
		const from = at("First");
		const tr = state.tr.insertText("", from, from + 2);
		expect(written(applied(state, tr))).toContain("Fir caption");
	});
});

describe("a carousel's captions", () => {
	test("can still be selected and formatted one at a time", () => {
		const { doc, state, at, written } = open("Carousel");
		const from = at("First") - 3;
		const selection = TextSelection.create(doc, from, from + 5);
		const next = applied(state, state.tr.setSelection(selection));
		expect(next.selection.eq(selection)).toBe(true);
		let bold = next;
		toggleMark(schema.marks.strong)(next, (tr) => (bold = applied(next, tr)));
		expect(written(bold)).toContain("**First** caption");
	});
});
