import "./dom";
import { afterEach, describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history } from "prosemirror-history";
import { loaded, textPos } from "./doc-fixture";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { pasteUrlKey } from "../src/chrome/paste-url";
import { pasteUrl } from "../src/plugins/paste-url";
import { selectionGuard } from "../src/plugins/selection-guard";

type Clipboard = Map<string, string>;

const views: EditorView[] = [];

afterEach(() => {
	for (const view of views.splice(0)) view.destroy();
});

const open = (source: string) => {
	const { baseline, doc } = loaded(source);
	const view = new EditorView(document.createElement("div"), {
		state: EditorState.create({
			doc,
			plugins: [history(), selectionGuard(), pasteUrl()],
		}),
	});
	views.push(view);
	return { view, written: () => serializeDoc(view.state.doc, baseline) };
};

const fire = (view: EditorView, type: string, clipboard: Clipboard) => {
	const event = new Event(type, { bubbles: true, cancelable: true });
	Object.defineProperty(event, "clipboardData", {
		value: {
			files: [],
			getData: (kind: string) => clipboard.get(kind) ?? "",
			setData: (kind: string, data: string) => clipboard.set(kind, data),
			clearData: () => clipboard.clear(),
		},
	});
	view.dom.dispatchEvent(event);
};

const select = (view: EditorView, text: string) => {
	const from = textPos(view.state.doc, text);
	const { tr, doc } = view.state;
	view.dispatch(
		tr.setSelection(TextSelection.create(doc, from, from + text.length)),
	);
};

const caretAfter = (view: EditorView, text: string) => {
	const at = textPos(view.state.doc, text) + text.length;
	const { tr, doc } = view.state;
	view.dispatch(tr.setSelection(TextSelection.create(doc, at)));
};

const taken = (view: EditorView, type: "copy" | "cut", text: string) => {
	const clipboard: Clipboard = new Map();
	select(view, text);
	fire(view, type, clipboard);
	expect(clipboard.get("text/plain")).toBe(text);
	return clipboard;
};

const menu = (view: EditorView) => pasteUrlKey.getState(view.state);

const RICH = [
	[
		"https://example.org",
		"[https://example.org](https://other.example.net/deep)",
	],
	["http://localhost:4321/x", "`http://localhost:4321/x`"],
	[
		"https://example.org/t",
		'[https://example.org/t](https://example.org/t "A title")',
	],
	[
		"https://example.org/b",
		"**[https://example.org/b](https://example.org/b)**",
	],
	["https://example.org/i", "_[https://example.org/i](https://example.org/i)_"],
] as const;

describe.each(RICH)("%s written as %s", (text, markdown) => {
	const source = `Para one.\n\nA ${markdown} tail.\n`;

	test("copied inside the editor it pastes back with all it carries", () => {
		const { view, written } = open(source);
		const clipboard = taken(view, "copy", text);
		caretAfter(view, "Para one.");
		fire(view, "paste", clipboard);
		expect(written()).toBe(source.replace("one.", `one.${markdown}`));
		expect(menu(view)).toBeNull();
	});

	test("cut and pasted back it restores the file", () => {
		const { view, written } = open(source);
		const clipboard = taken(view, "cut", text);
		expect(written()).not.toContain(text);
		fire(view, "paste", clipboard);
		expect(written()).toBe(source);
		expect(menu(view)).toBeNull();
	});

	test("pasted from another Postkit tab it arrives whole", () => {
		const clipboard = taken(open(source).view, "copy", text);
		const { view, written } = open("Second tab.\n");
		caretAfter(view, "Second tab.");
		fire(view, "paste", clipboard);
		expect(written()).toBe(`Second tab.${markdown}\n`);
		expect(menu(view)).toBeNull();
	});
});

const URL_TEXT = "https://example.org/page?a=1&b=2";
const HTML_URL = URL_TEXT.replace("&", "&amp;");

const pasted = (html: string | null, plain = URL_TEXT) => {
	const { view, written } = open("Intro\n");
	caretAfter(view, "Intro");
	const clipboard: Clipboard = new Map([["text/plain", plain]]);
	if (html !== null) clipboard.set("text/html", html);
	fire(view, "paste", clipboard);
	return { text: written(), menu: menu(view) };
};

describe("a clipboard with nothing richer than the URL gets the menu", () => {
	test.each([
		["an address bar's plain text", null],
		["the URL as HTML text", HTML_URL],
		["the URL in a paragraph", `<p>${HTML_URL}</p>`],
		["a bare link", `<a href="${HTML_URL}">${HTML_URL}</a>`],
		[
			"a browser's fragment around a bare link",
			`<html><body>\n<!--StartFragment--><a href="${HTML_URL}">${HTML_URL}</a><!--EndFragment-->\n</body></html>`,
		],
		[
			"a page's bare link with its charset and style",
			`<meta charset="utf-8"><a href="${HTML_URL}" style="color: red;">${HTML_URL}</a>`,
		],
	])("%s", (_, html) => {
		const { text, menu } = pasted(html);
		expect(menu?.url).toBe(URL_TEXT);
		expect(text).toBe(`Intro[${URL_TEXT}](${URL_TEXT})\n`);
	});

	test("a page's link to a bare host keeps the menu", () => {
		const url = "https://example.org";
		const { menu } = pasted(`<a href="${url}/">${url}</a>`, url);
		expect(menu?.url).toBe(url);
	});
});

describe("a clipboard with more than the URL pastes as usual", () => {
	test.each([
		[
			"a link copied with its title text",
			`<a href="${HTML_URL}">Read more</a>`,
			`Intro[Read more](${URL_TEXT})\n`,
		],
		[
			"a link with another target",
			`<a href="https://other.example.net/deep">${HTML_URL}</a>`,
			`Intro[${URL_TEXT.replace("&", "\\&")}](https://other.example.net/deep)\n`,
		],
		[
			"a titled link",
			`<a href="${HTML_URL}" title="Why">${HTML_URL}</a>`,
			`Intro[${URL_TEXT}](${URL_TEXT} "Why")\n`,
		],
		["bold text", `<b>${HTML_URL}</b>`, null],
		["code", `<code>${HTML_URL}</code>`, `Intro\`${URL_TEXT}\`\n`],
		["a heading", `<h2>${HTML_URL}</h2>`, null],
		["a list", `<ul><li>${HTML_URL}</li></ul>`, null],
		["a quote", `<blockquote><p>${HTML_URL}</p></blockquote>`, null],
		["text around the URL", `<p>See ${HTML_URL}</p>`, null],
		["a second paragraph", `<p>${HTML_URL}</p><p>More</p>`, null],
	])("%s", (_, html, written) => {
		const { text, menu } = pasted(html);
		expect(menu).toBeNull();
		if (written) expect(text).toBe(written);
	});

	test("a ProseMirror slice of the bare URL", () => {
		const { menu } = pasted(`<p data-pm-slice="1 1 []">${HTML_URL}</p>`);
		expect(menu).toBeNull();
	});
});
