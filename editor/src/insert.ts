import type { Command } from "prosemirror-state";
import { Fragment, Slice, type Node as PmNode } from "prosemirror-model";
import { dropPoint } from "prosemirror-transform";
import { componentNodeName, schema } from "./mdx-doc/schema";
import type { JsxAttribute } from "./mdx-doc/attributes";
import type { ComponentSpec } from "blog.hloth.dev-shared/src/component-specs";

const assetNode = (spec: ComponentSpec, identifiers: string[]) => {
	const attributes: JsxAttribute[] = [];
	spec.props
		.filter((prop) => prop.kind === "asset")
		.forEach((prop, index) => {
			const identifier = identifiers[index];
			if (identifier)
				attributes.push({
					kind: "expression",
					name: prop.name,
					value: identifier,
				});
		});
	if (!attributes.length) return null;
	attributes.push({ kind: "string", name: "alt", value: "" });
	return schema.nodes[componentNodeName(spec.name)].createChecked({
		name: spec.name,
		attributes,
	});
};

export const blockDropPoint = (doc: PmNode, pos: number, node: PmNode) =>
	dropPoint(doc, pos, new Slice(Fragment.from(node), 0, 0)) ?? pos;

export const insertAssetAt =
	(spec: ComponentSpec, identifiers: string[], at: number): Command =>
	(state, dispatch) => {
		const node = assetNode(spec, identifiers);
		if (!node) return false;
		const target = blockDropPoint(state.doc, at, node);
		dispatch?.(state.tr.insert(target, node).scrollIntoView());
		return true;
	};
