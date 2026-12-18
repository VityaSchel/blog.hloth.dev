import type { Node as PmNode, NodeSpec } from "prosemirror-model";
import { tableNodes } from "./table";
import { spanAttrs } from "../spans";

export const footnoteLabel = (node: PmNode) =>
	String(node.attrs.label ?? node.attrs.identifier);

const blockNodes = {
	paragraph: {
		attrs: spanAttrs,
		content: "inline*",
		parseDOM: [{ tag: "p" }],
		group: "block",
		toDOM: () => ["p", 0],
	},
	heading: {
		attrs: { depth: { default: 1 }, ...spanAttrs },
		content: "inline*",
		group: "block",
		defining: true,
		parseDOM: [1, 2, 3, 4, 5, 6].map((depth) => ({
			tag: `h${depth}`,
			attrs: { depth },
		})),
		toDOM: (node) => [`h${node.attrs.depth}`, 0],
	},
	blockquote: {
		attrs: spanAttrs,
		content: "block+",
		group: "block",
		defining: true,
		parseDOM: [{ tag: "blockquote" }],
		toDOM: () => ["blockquote", 0],
	},
	codeBlock: {
		attrs: { lang: { default: null }, meta: { default: null }, ...spanAttrs },
		content: "text*",
		marks: "",
		code: true,
		group: "block",
		defining: true,
		parseDOM: [{ tag: "pre", preserveWhitespace: "full" as const }],
		toDOM: (node) => ["pre", { "data-lang": node.attrs.lang }, ["code", 0]],
	},
	list: {
		attrs: {
			ordered: { default: false },
			start: { default: null },
			spread: { default: false },
			...spanAttrs,
		},
		content: "listItem+",
		group: "block",
		parseDOM: [
			{ tag: "ul", attrs: { ordered: false } },
			{ tag: "ol", attrs: { ordered: true } },
		],
		toDOM: (node) =>
			node.attrs.ordered
				? ["ol", { start: node.attrs.start === 1 ? null : node.attrs.start }, 0]
				: ["ul", 0],
	},
	listItem: {
		attrs: { checked: { default: null }, spread: { default: false } },
		content: "block+",
		defining: true,
		parseDOM: [{ tag: "li" }],
		toDOM: () => ["li", 0],
	},
	thematicBreak: {
		attrs: { variant: { default: "dashes" }, ...spanAttrs },
		group: "block",
		parseDOM: [{ tag: "hr" }],
		toDOM: ({ attrs: { variant } }) => [
			"hr",
			variant ? { type: variant, class: variant } : {},
		],
	},
	...tableNodes,
	jsxBlock: {
		attrs: {
			name: { default: null },
			attributes: { default: [] },
			selfClosing: { default: false },
			...spanAttrs,
		},
		content: "block*",
		group: "block",
		defining: true,
		isolating: true,
		toDOM: (node) => ["div", { "data-jsx": node.attrs.name }, 0],
	},
	footnotes: {
		content: "footnoteDefinition*",
		isolating: true,
		selectable: false,
		draggable: false,
		toDOM: () => [
			"section",
			{ class: "footnotes", "data-footnotes": "" },
			[
				"h2",
				{ class: "sr-only", id: "footnote-label", contenteditable: "false" },
				"Footnotes",
			],
			["ol", 0],
		],
	},
	footnoteDefinition: {
		attrs: { identifier: {}, label: { default: null }, ...spanAttrs },
		content: "paragraph+",
		isolating: true,
		selectable: false,
		draggable: false,
		toDOM: (node) => [
			"li",
			{
				id: `user-content-fn-${node.attrs.identifier}`,
				"data-footnote": node.attrs.identifier,
			},
			0,
		],
	},
	unknownBlock: {
		attrs: { mdastType: {}, value: { default: "" }, ...spanAttrs },
		group: "block",
		atom: true,
		toDOM: (node) => ["pre", { "data-unknown": node.attrs.mdastType }],
	},
} satisfies Record<string, NodeSpec>;

const inlineNodes = {
	text: { group: "inline" },
	hardBreak: {
		inline: true,
		group: "inline",
		selectable: false,
		parseDOM: [{ tag: "br" }],
		toDOM: () => ["br"],
	},
	jsxInline: {
		attrs: {
			name: { default: null },
			attributes: { default: [] },
			...spanAttrs,
		},
		inline: true,
		group: "inline",
		atom: true,
		selectable: false,
		draggable: false,
		toDOM: (node) => ["span", { "data-jsx": node.attrs.name }],
	},
	footnoteReference: {
		attrs: { identifier: {}, label: { default: null }, ...spanAttrs },
		inline: true,
		group: "inline",
		atom: true,
		draggable: false,
		toDOM: (node) => [
			"sup",
			{
				class: "postkit-footnote-ref",
				"data-postkit-footnote": footnoteLabel(node),
			},
			[
				"a",
				{ "data-footnote-ref": "", draggable: "false" },
				footnoteLabel(node),
			],
		],
	},
	unknownInline: {
		attrs: { mdastType: {}, value: { default: "" }, ...spanAttrs },
		inline: true,
		group: "inline",
		atom: true,
		toDOM: (node) => ["code", { "data-unknown": node.attrs.mdastType }],
	},
} satisfies Record<string, NodeSpec>;

export const nodes = {
	doc: { content: "block+ footnotes?" },
	...blockNodes,
	...inlineNodes,
} satisfies Record<string, NodeSpec>;
