import type { MarkSpec } from "prosemirror-model";
import type { JsxAttribute } from "../attributes";

const jsxDomAttributes = (attributes: JsxAttribute[]) =>
	Object.fromEntries(
		attributes.flatMap((attribute) =>
			attribute.kind === "string" ? [[attribute.name, attribute.value]] : [],
		),
	);

const EXTERNAL_REL = "nofollow noreferrer";

const isExternal = (url: string) =>
	/^[a-z][a-z\d+\-.]*:/i.test(url)
		? /^https?:/i.test(url)
		: url.startsWith("//");

export const marks = {
	jsx: {
		attrs: { name: {}, attributes: { default: [] } },
		inclusive: false,
		parseDOM: [{ tag: "mark", attrs: { name: "mark", attributes: [] } }],
		toDOM: (mark) => [
			mark.attrs.name,
			jsxDomAttributes(mark.attrs.attributes),
			0,
		],
	},
	strong: {
		parseDOM: [
			{ tag: "strong" },
			{ tag: "b" },
			{ style: "font-weight=bold" },
			{ style: "font-weight=700" },
		],
		toDOM: () => ["strong", 0],
	},
	emphasis: {
		parseDOM: [{ tag: "em" }, { tag: "i" }, { style: "font-style=italic" }],
		toDOM: () => ["em", 0],
	},
	strikethrough: {
		parseDOM: [{ tag: "del" }, { tag: "s" }, { tag: "strike" }],
		toDOM: () => ["del", 0],
	},
	code: {
		code: true,
		excludes: "strong emphasis strikethrough jsx code",
		parseDOM: [{ tag: "code" }],
		toDOM: () => ["code", 0],
	},
	link: {
		attrs: { url: {}, title: { default: null } },
		inclusive: false,
		parseDOM: [
			{
				tag: "a[href]",
				getAttrs: (element: HTMLElement) => ({
					url: element.getAttribute("href"),
					title: element.getAttribute("title"),
				}),
			},
		],
		toDOM: (mark) => [
			"a",
			{
				href: mark.attrs.url,
				title: mark.attrs.title,
				rel: isExternal(String(mark.attrs.url)) ? EXTERNAL_REL : null,
				draggable: "false",
			},
			0,
		],
	},
	linkReference: {
		attrs: { identifier: {}, label: { default: null }, referenceType: {} },
		inclusive: false,
		toDOM: () => ["a", 0],
	},
	glyph: {
		attrs: { source: {} },
		inclusive: false,
		parseDOM: [
			{
				tag: "span.postkit-glyph[data-postkit-source]",
				getAttrs: (element: HTMLElement) => ({
					source: element.getAttribute("data-postkit-source"),
				}),
			},
		],
		toDOM: (mark) => [
			"span",
			{ class: "postkit-glyph", "data-postkit-source": mark.attrs.source },
			0,
		],
	},
} satisfies Record<string, MarkSpec>;
