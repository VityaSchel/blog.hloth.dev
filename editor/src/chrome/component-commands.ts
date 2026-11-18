import { NodeSelection, type Command } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import { schema } from "../mdx-doc/schema";
import {
	jsxAttributes,
	withAttribute,
	type AttributeInput,
} from "../mdx-doc/attributes";

export const setComponentAttribute =
	(pos: number, name: string, input: AttributeInput): Command =>
	(state, dispatch) => {
		const node = state.doc.nodeAt(pos);
		if (!node) return false;
		const attributes = withAttribute(jsxAttributes(node), name, input);
		const tr = closeHistory(state.tr).setNodeMarkup(pos, undefined, {
			...node.attrs,
			attributes,
		});
		const { selection } = state;
		if (selection instanceof NodeSelection && selection.from === pos)
			tr.setSelection(NodeSelection.create(tr.doc, pos));
		dispatch?.(tr);
		return true;
	};

export const emojiNode = (code: string) =>
	schema.nodes.emoji.create({
		name: "Emoji",
		attributes: [{ kind: "string", name: "icon", value: code }],
	});

export const insertEmoji =
	(code: string): Command =>
	(state, dispatch) => {
		dispatch?.(state.tr.replaceSelectionWith(emojiNode(code)).scrollIntoView());
		return true;
	};
