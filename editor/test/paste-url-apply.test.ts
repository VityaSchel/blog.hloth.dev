import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { history, redo, undo } from "prosemirror-history";
import { loaded, textPos } from "./doc-fixture";
import { serializeDoc } from "../src/mdx-doc/serialize";
import {
	applyPaste,
	keepPaste,
	linkPaste,
	pasteUrlKey,
	replacesParagraph,
	type PasteChoice,
} from "../src/chrome/paste-url";
import { pasteUrl } from "../src/plugins/paste-url";

const YOUTUBE = "https://www.youtube.com/watch?v=SaXj8yW1Sps";
const SOURCE = [
	"## Heading",
	"",
	"Intro paragraph.",
	"",
	"Watch this video now.",
	"",
	"- An item",
	"",
	"Last paragraph.",
	"",
].join("\n");

const start = (after: string, empty = false) => {
	const { baseline, doc } = loaded(SOURCE);
	const at = textPos(doc, after) + after.length;
	let state = EditorState.create({
		doc,
		selection: TextSelection.create(doc, at),
		plugins: [history(), pasteUrl()],
	});
	if (empty) state = state.apply(state.tr.split(at));
	return { baseline, state };
};

const paste = (state: EditorState, url: string) =>
	state.apply(linkPaste(state, url)!);

const choose = (state: EditorState, choice: PasteChoice) =>
	state.apply(applyPaste(state, pasteUrlKey.getState(state)!, choice)!);

const run = (state: EditorState, command: typeof undo) => {
	let next = state;
	command(state, (tr) => (next = state.apply(tr)));
	return next;
};

describe("a pasted URL lands as a link with a menu", () => {
	test("alone on a new line: a link and three choices", () => {
		const { baseline, state } = start("Intro paragraph.", true);
		const next = paste(state, YOUTUBE);
		expect(pasteUrlKey.getState(next)?.choices).toEqual([
			"link",
			"embed",
			"card",
		]);
		expect(serializeDoc(next.doc, baseline)).toBe(
			SOURCE.replace(
				"Intro paragraph.\n",
				`Intro paragraph.\n\n[${YOUTUBE}](${YOUTUBE})\n`,
			),
		);
		expect(replacesParagraph(next, pasteUrlKey.getState(next)!)).toBe(true);
	});

	test("a non-embeddable URL offers Link and Rich link", () => {
		const next = paste(
			start("Intro paragraph.", true).state,
			"https://example.org",
		);
		expect(pasteUrlKey.getState(next)?.choices).toEqual(["link", "card"]);
	});

	test("in a heading the paste is a link and no menu opens", () => {
		const next = paste(start("Heading").state, YOUTUBE);
		expect(next.doc.firstChild!.textContent).toBe(`Heading${YOUTUBE}`);
		expect(pasteUrlKey.getState(next)).toBeNull();
	});

	test("over a selection the plugin leaves the paste alone", () => {
		const { state } = start("Intro paragraph.");
		const ranged = state.apply(
			state.tr.setSelection(TextSelection.create(state.doc, 1, 4)),
		);
		expect(linkPaste(ranged, YOUTUBE)).toBeNull();
	});
});

describe("choosing a block replaces the paste", () => {
	test("Embed replaces a paragraph that holds only the URL", () => {
		const { baseline, state } = start("Intro paragraph.", true);
		const next = choose(paste(state, YOUTUBE), "embed");
		expect(serializeDoc(next.doc, baseline)).toBe(
			SOURCE.replace(
				"Intro paragraph.\n",
				`Intro paragraph.\n\n<Embed url="${YOUTUBE}" />\n`,
			),
		);
		expect(next.selection.toJSON()).toMatchObject({ type: "node" });
		expect(pasteUrlKey.getState(next)).toBeNull();
	});

	test("Rich link writes the site's RichLink", () => {
		const { baseline, state } = start("Intro paragraph.", true);
		const next = choose(paste(state, "https://example.org"), "card");
		expect(serializeDoc(next.doc, baseline)).toBe(
			SOURCE.replace(
				"Intro paragraph.\n",
				'Intro paragraph.\n\n<RichLink url="https://example.org" />\n',
			),
		);
	});

	test("in a sentence the block goes below and the sentence is as before", () => {
		const { baseline, state } = start("Watch this");
		const pasted = paste(state, YOUTUBE);
		expect(replacesParagraph(pasted, pasteUrlKey.getState(pasted)!)).toBe(
			false,
		);
		expect(serializeDoc(choose(pasted, "embed").doc, baseline)).toBe(
			SOURCE.replace(
				"Watch this video now.\n",
				`Watch this video now.\n\n<Embed url="${YOUTUBE}" />\n`,
			),
		);
	});

	test("in a list item the block goes below the list", () => {
		const { baseline, state } = start("An item");
		const next = choose(paste(state, "https://example.org"), "card");
		expect(serializeDoc(next.doc, baseline)).toBe(
			SOURCE.replace(
				"- An item\n",
				'- An item\n\n<RichLink url="https://example.org" />\n',
			),
		);
	});

	test("Link keeps the paste and closes the menu", () => {
		const { state } = start("Intro paragraph.", true);
		const pasted = paste(state, YOUTUBE);
		const next = choose(pasted, "link");
		expect(next.doc.eq(pasted.doc)).toBe(true);
		expect(pasteUrlKey.getState(next)).toBeNull();
	});
});

describe("undo and the menu's life", () => {
	test("⌘Z goes back to the link, a second ⌘Z removes the paste, ⇧⌘Z redoes", () => {
		const { baseline, state } = start("Intro paragraph.", true);
		const linked = paste(state, YOUTUBE);
		const embedded = choose(linked, "embed");
		const once = run(embedded, undo);
		expect(once.doc.eq(linked.doc)).toBe(true);
		expect(once.selection.head).toBe(linked.selection.head);
		expect(pasteUrlKey.getState(once)).toBeNull();
		const twice = run(once, undo);
		expect(twice.doc.eq(state.doc)).toBe(true);
		expect(run(run(twice, redo), redo).doc.eq(embedded.doc)).toBe(true);
		expect(serializeDoc(twice.doc, baseline)).toBe(SOURCE);
	});

	test("typing on or moving the caret closes the menu", () => {
		const pasted = paste(start("Intro paragraph.", true).state, YOUTUBE);
		const paste0 = pasteUrlKey.getState(pasted)!;
		expect(keepPaste(paste0, pasted.tr)).toBe(paste0);
		expect(
			pasteUrlKey.getState(pasted.apply(pasted.tr.insertText(" "))),
		).toBeNull();
		const moved = pasted.tr.setSelection(
			TextSelection.create(pasted.doc, paste0.from),
		);
		expect(pasteUrlKey.getState(pasted.apply(moved))).toBeNull();
	});
});
