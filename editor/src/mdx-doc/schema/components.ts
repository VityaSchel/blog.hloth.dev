import type { NodeSpec, Node as PmNode } from "prosemirror-model";
import {
	componentSpecs,
	type ComponentSpec,
} from "blog.hloth.dev-shared/src/component-specs";
import { spanAttrs } from "../spans";
import { inlineImageSpec } from "./inline-image";

export const componentNodeName = (component: string) =>
	component.charAt(0).toLowerCase() + component.slice(1);

export const componentNames = new Map(
	componentSpecs.map((spec) => [componentNodeName(spec.name), spec] as const),
);

const footnoteSpec: ComponentSpec = {
	name: "Footnote",
	label: "Footnote",
	container: false,
	inline: true,
	content: null,
	rootTag: "sup",
	slotTag: null,
	props: [],
};

const ownSpecs = new Map([
	["footnoteReference", footnoteSpec],
	["inlineImage", inlineImageSpec],
]);

export const specForNode = (nodeName: string): ComponentSpec | undefined =>
	ownSpecs.get(nodeName) ?? componentNames.get(nodeName);

export const hasSettings = (spec: ComponentSpec | null | undefined) =>
	Boolean(spec && (spec.props.length || spec === footnoteSpec));

const attrsFor = (spec: ComponentSpec) => ({
	name: { default: spec.name },
	attributes: { default: [] },
	...spanAttrs,
});

const blockSpec = (spec: ComponentSpec): NodeSpec =>
	spec.content === null
		? {
				attrs: attrsFor(spec),
				group: "block",
				atom: true,
				selectable: true,
				draggable: false,
				toDOM: () => ["div", { "data-component": spec.name }],
			}
		: {
				attrs: { ...attrsFor(spec), oneLine: { default: null } },
				content: spec.content,
				group: "block",
				isolating: true,
				defining: true,
				selectable: true,
				draggable: false,
				toDOM: () => ["div", { "data-component": spec.name }, 0],
			};

const inlineSpec = (spec: ComponentSpec): NodeSpec => ({
	attrs: attrsFor(spec),
	inline: true,
	group: "inline",
	atom: true,
	selectable: false,
	draggable: false,
	toDOM: () => ["span", { "data-component": spec.name }],
});

const isInlineSpec = (spec: ComponentSpec) =>
	spec.inline && spec.content === null;

export const componentNodes = Object.fromEntries(
	componentSpecs.map((spec) => [
		componentNodeName(spec.name),
		isInlineSpec(spec) ? inlineSpec(spec) : blockSpec(spec),
	]),
) as Record<string, NodeSpec>;

export const isComponentNode = (nodeName: string) =>
	componentNames.has(nodeName);

export const isComponentBlock = (node: PmNode) =>
	node.type.name === "jsxBlock" || isComponentNode(node.type.name);
