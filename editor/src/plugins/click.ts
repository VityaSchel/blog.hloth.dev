import { Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { attributeValue, jsxAttributes } from "../mdx-doc/attributes";

type EmojiTarget = { pos: number; icon: string };

export const emojiTargetKey = new PluginKey<EmojiTarget | null>("emojiTarget");

const mapped = (target: EmojiTarget | null, tr: Transaction) => {
	if (!target || !tr.docChanged) return target;
	const pos = tr.mapping.map(target.pos);
	return tr.doc.nodeAt(pos)?.type.name === "emoji" ? { ...target, pos } : null;
};

const openPicker = (
	view: EditorView,
	node: PmNode,
	nodePos: number,
	event: MouseEvent,
) => {
	if (node.type.name !== "emoji") return false;
	event.preventDefault();
	const icon = attributeValue(jsxAttributes(node), "icon") ?? "";
	view.dispatch(view.state.tr.setMeta(emojiTargetKey, { pos: nodePos, icon }));
	return true;
};

export const emojiClick = () =>
	new Plugin<EmojiTarget | null>({
		key: emojiTargetKey,
		state: {
			init: () => null,
			apply: (tr, target) => {
				const meta = tr.getMeta(emojiTargetKey) as
					| EmojiTarget
					| null
					| undefined;
				return meta === undefined ? mapped(target, tr) : meta;
			},
		},
		props: {
			handleClickOn: (view, _pos, node, nodePos, event) =>
				openPicker(view, node, nodePos, event),
			handleDoubleClickOn: (view, _pos, node, nodePos, event) =>
				openPicker(view, node, nodePos, event),
			handleClick(view) {
				if (emojiTargetKey.getState(view.state))
					view.dispatch(view.state.tr.setMeta(emojiTargetKey, null));
				return false;
			},
		},
	});
