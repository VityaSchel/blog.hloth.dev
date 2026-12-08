import type {
	DOMOutputSpec,
	Node as PmNode,
	NodeSpec,
} from "prosemirror-model";
import { spanAttrs } from "../spans";

const ALIGNS = ["left", "center", "right"];

const alignOf = (element: HTMLElement) => {
	const value = element.getAttribute("align") ?? element.style.textAlign;
	return ALIGNS.includes(value) ? value : null;
};

const cellDOM = (node: PmNode): DOMOutputSpec => [
	node.attrs.header ? "th" : "td",
	node.attrs.align ? { align: node.attrs.align } : {},
	0,
];

export const tableNodes = {
	table: {
		attrs: { align: { default: [] }, ...spanAttrs },
		content: "tableHead tableBody? | tableBody",
		group: "block",
		parseDOM: [{ tag: "table" }],
		toDOM: () => ["table", 0],
	},
	tableHead: {
		content: "tableRow",
		parseDOM: [{ tag: "thead" }],
		toDOM: () => ["thead", 0],
	},
	tableBody: {
		content: "tableRow+",
		parseDOM: [{ tag: "tbody" }],
		toDOM: () => ["tbody", 0],
	},
	tableRow: {
		content: "tableCell+",
		parseDOM: [{ tag: "tr" }],
		toDOM: () => ["tr", 0],
	},
	tableCell: {
		attrs: { header: { default: false }, align: { default: null } },
		content: "inline*",
		parseDOM: ["td", "th"].map((tag) => ({
			tag,
			getAttrs: (element: HTMLElement) => ({
				header: tag === "th",
				align: alignOf(element),
			}),
		})),
		toDOM: cellDOM,
	},
} satisfies Record<string, NodeSpec>;
