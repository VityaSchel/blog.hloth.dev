import type { EditorState, Transaction } from "prosemirror-state";
import {
	componentSpec,
	type ComponentSpec,
} from "blog.hloth.dev-shared/src/component-specs";
import { componentNodeName, schema } from "../mdx-doc/schema";
import { insertAfterBlock } from "./blocks";

type Dispatch = (tr: Transaction) => void;

const emptyImage = () =>
	schema.nodes.image.createChecked({
		name: "Image",
		attributes: [{ kind: "string", name: "alt", value: "" }],
	});

const componentNode = (spec: ComponentSpec) => {
	const type = schema.nodes[componentNodeName(spec.name)];
	const attrs = {
		name: spec.name,
		attributes: spec.props
			.filter((prop) => prop.kind === "string" && prop.required)
			.map((prop) => ({ kind: "string" as const, name: prop.name, value: "" })),
	};
	if (type.isAtom) return type.create(attrs);
	if (spec.content === "(image | video)+" || spec.content === "image")
		return type.createChecked(attrs, emptyImage());
	if (spec.name === "Attachments")
		return type.createChecked(
			attrs,
			schema.nodes.list.createChecked(
				{ ordered: false },
				schema.nodes.listItem.createChecked(
					null,
					schema.nodes.paragraph.create(),
				),
			),
		);
	return type.createChecked(attrs, schema.nodes.paragraph.create());
};

export const componentByName = (name: string) => {
	const spec = componentSpec(name);
	if (!spec) throw new Error(`unknown component ${name}`);
	return componentNode(spec);
};

export const component =
	(name: string, editAfter = false) =>
	(state: EditorState, dispatch: Dispatch): boolean => {
		const spec = componentSpec(name);
		if (!spec) return false;
		insertAfterBlock(componentNode(spec), !editAfter)(state, dispatch);
		return editAfter;
	};
