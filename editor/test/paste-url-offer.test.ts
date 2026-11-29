import { describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { loaded, textPos } from "./doc-fixture";
import { linkPaste, pasteUrlKey } from "../src/chrome/paste-url";
import { pasteUrl } from "../src/plugins/paste-url";
import { pasteRows } from "../src/chrome/paste-rows";

const YOUTUBE = "https://www.youtube.com/watch?v=SaXj8yW1Sps";
const LINKED = "a [link](https://blog.hloth.dev).\n";

const caretAfter = (source: string, text: string) => {
	const { doc } = loaded(source);
	const at = textPos(doc, text) + text.length;
	const state = EditorState.create({
		doc,
		selection: TextSelection.create(doc, at),
		plugins: [pasteUrl()],
	});
	return { state };
};

describe("a URL pasted where a link already is", () => {
	test("inside the link it is an ordinary paste with no menu", () => {
		const { state } = caretAfter(LINKED, "li");
		expect(linkPaste(state, YOUTUBE)).toBeNull();
	});

	test("with the link mark stored it is an ordinary paste too", () => {
		const { state } = caretAfter("a link.\n", "a ");
		const link = state.schema.marks.link.create({ url: "https://a.org" });
		expect(linkPaste(state.apply(state.tr.addStoredMark(link)), YOUTUBE)).toBe(
			null,
		);
	});

	test("right after the link it is a new link beside it, with the menu", () => {
		const { state } = caretAfter(LINKED, "link");
		const next = state.apply(linkPaste(state, YOUTUBE)!);
		const urls: string[] = [];
		next.doc.descendants((node) => {
			const link = node.isText && state.schema.marks.link.isInSet(node.marks);
			if (link) urls.push(`${node.text} -> ${link.attrs.url}`);
		});
		expect(urls).toEqual([
			"link -> https://blog.hloth.dev",
			`${YOUTUBE} -> ${YOUTUBE}`,
		]);
		expect(pasteUrlKey.getState(next)?.url).toBe(YOUTUBE);
	});
});

const onNewLine = (url: string) => {
	const { state } = caretAfter("Intro.\n", "Intro.");
	const split = state.apply(state.tr.split(state.selection.from));
	const next = split.apply(linkPaste(split, url)!);
	const choices = pasteUrlKey.getState(next)?.choices;
	const embed = pasteRows(url, choices ?? [], null).find(
		(row) => row.id === "embed",
	);
	return { choices, embed: embed?.description };
};

describe("Embed is offered for X only on a post", () => {
	test.each([
		"https://x.com/hloth",
		"https://twitter.com/hloth",
		"https://x.com/hloth/likes",
		"https://x.com/home",
		"https://x.com/i/lists/1",
	])("%s offers Link and Link card", (url) =>
		expect(onNewLine(url).choices).toEqual(["link", "card"]),
	);

	test.each([
		"https://x.com/hloth/status/1862948393712345678",
		"https://twitter.com/hloth/status/1862948393712345678?s=20",
		"https://www.x.com/hloth/status/1862948393712345678/photo/1",
	])("%s offers the Embed too", (url) =>
		expect(onNewLine(url)).toEqual({
			choices: ["link", "embed", "card"],
			embed: "Twitter player",
		}),
	);
});

describe("⌘Z while the menu is open", () => {
	test("undoes the whole paste, its own undo step, and closes the menu", () => {
		const { doc } = loaded("Intro.\n");
		const at = textPos(doc, "Intro.") + "Intro.".length;
		const before = EditorState.create({
			doc,
			selection: TextSelection.create(doc, at),
			plugins: [history(), pasteUrl()],
		});
		const typed = before.apply(before.tr.insertText(" See "));
		const pasted = typed.apply(linkPaste(typed, YOUTUBE)!);
		expect(pasteUrlKey.getState(pasted)?.url).toBe(YOUTUBE);
		let undone = pasted;
		undo(pasted, (tr) => (undone = pasted.apply(tr)));
		expect(undone.doc.eq(typed.doc)).toBe(true);
		expect(pasteUrlKey.getState(undone)).toBeNull();
	});
});
