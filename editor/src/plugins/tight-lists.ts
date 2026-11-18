import { Plugin, PluginKey } from "prosemirror-state";
import {
	Decoration,
	DecorationSet,
	type NodeView,
	type NodeViewConstructor,
} from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { rendersAsFragment } from "../nodeviews/paragraph";
import { schema } from "../mdx-doc/schema";
import { fitsOneLine } from "../mdx-doc/line";

const TIGHT = { "data-postkit-tight": "" };

export const isTightList = (list: PmNode) => {
	if (list.attrs.spread) return false;
	let tight = true;
	list.forEach((item) => {
		if (item.attrs.spread) tight = false;
	});
	return tight;
};

export const isEmptyDefinition = (node: PmNode) =>
	node.type === schema.nodes.footnoteDefinition &&
	node.childCount === 1 &&
	node.firstChild!.content.size === 0;

const tightDecoration = (from: number, node: PmNode) =>
	Decoration.node(from, from + node.nodeSize, TIGHT, { tight: true });

const tightParagraphs = (doc: PmNode) => {
	const decorations: Decoration[] = [];
	doc.descendants((node, pos) => {
		if (isEmptyDefinition(node)) {
			decorations.push(tightDecoration(pos + 1, node.firstChild!));
			return false;
		}
		if (fitsOneLine(node) && node.firstChild) {
			decorations.push(tightDecoration(pos + 1, node.firstChild));
			return false;
		}
		if (node.type !== schema.nodes.list || !isTightList(node))
			return !node.isTextblock;
		node.forEach((item, itemOffset) =>
			item.forEach((child, childOffset) => {
				if (child.type !== schema.nodes.paragraph) return;
				const from = pos + 1 + itemOffset + 1 + childOffset;
				decorations.push(tightDecoration(from, child));
			}),
		);
		return true;
	});
	return DecorationSet.create(doc, decorations);
};

const tightIn = (decorations: readonly Decoration[]) =>
	decorations.some((decoration) => decoration.spec.tight === true);

const tagOf = (tight: boolean, fragment: boolean) => {
	if (fragment) return "div";
	return tight ? "span" : "p";
};

class ParagraphView implements NodeView {
	dom: HTMLElement;
	contentDOM: HTMLElement;
	private fragment: boolean;

	constructor(
		private node: PmNode,
		private tight: boolean,
	) {
		this.fragment = rendersAsFragment(node);
		this.dom = this.contentDOM = document.createElement(
			tagOf(tight, this.fragment),
		);
		if (this.fragment) {
			this.dom.className = "postkit-paragraph-fragment";
			this.dom.dataset.postkitFragment = "";
		}
	}

	update(node: PmNode, decorations: readonly Decoration[]) {
		if (node.type !== this.node.type || tightIn(decorations) !== this.tight)
			return false;
		if (rendersAsFragment(node) !== this.fragment) return false;
		this.node = node;
		return true;
	}
}

const paragraphView: NodeViewConstructor = (
	node,
	_view,
	_getPos,
	decorations,
) => new ParagraphView(node, tightIn(decorations));

const tightKey = new PluginKey<DecorationSet>("postkit-tight-lists");

export const tightLists = () =>
	new Plugin<DecorationSet>({
		key: tightKey,
		state: {
			init: (_config, state) => tightParagraphs(state.doc),
			apply: (tr, previous) =>
				tr.docChanged ? tightParagraphs(tr.doc) : previous,
		},
		props: {
			decorations: (state) => tightKey.getState(state),
			nodeViews: { paragraph: paragraphView },
		},
	});
