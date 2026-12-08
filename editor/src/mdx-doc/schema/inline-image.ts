import type { Node as PmNode, NodeSpec } from "prosemirror-model";
import { NodeSelection, type Selection } from "prosemirror-state";
import type { ComponentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { spanAttrs } from "../spans";

const MARKER = "data-postkit-inline-image";

export const inlineImageSpec: ComponentSpec = {
	name: "InlineImage",
	label: "Inline image",
	container: false,
	inline: true,
	content: null,
	rootTag: "img",
	slotTag: null,
	props: [
		{ kind: "asset", name: "src", label: "Source", accept: "image" },
		{
			kind: "string",
			name: "alt",
			label: "Alt text",
			required: true,
			allowEmpty: true,
		},
	],
};

export const inlineImageNodes = {
	inlineImage: {
		attrs: {
			url: {},
			alt: { default: "" },
			title: { default: null },
			...spanAttrs,
		},
		inline: true,
		group: "inline",
		atom: true,
		draggable: false,
		parseDOM: [
			{
				tag: `img[${MARKER}]`,
				getAttrs: (dom: HTMLElement) => ({
					url: dom.getAttribute(MARKER),
					alt: dom.getAttribute("alt") ?? "",
					title: dom.getAttribute("title"),
				}),
			},
		],
		toDOM: (node: PmNode) => [
			"img",
			{
				[MARKER]: node.attrs.url,
				alt: node.attrs.alt,
				title: node.attrs.title,
			},
		],
	},
} satisfies Record<string, NodeSpec>;

export const isInlineImage = (node: PmNode | null | undefined) =>
	node?.type.name === "inlineImage";

export const inlineImageSelected = (selection: Selection) =>
	selection instanceof NodeSelection && isInlineImage(selection.node);

const TYPES_AFTER = new Set(["footnoteReference", "inlineImage"]);

export const typesAfterSelection = (selection: Selection) =>
	selection instanceof NodeSelection &&
	TYPES_AFTER.has(selection.node.type.name);
