import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import { touched } from "./touched";
import {
	hostsBlockComponent,
	isBlockComponentMark,
} from "../nodeviews/paragraph";

const runsKey = new PluginKey<DecorationSet>("blockComponentRuns");

const RUN = { nodeName: "p", class: "postkit-run" };

const lead = () => {
	const marker = document.createElement("span");
	marker.className = "postkit-run-lead";
	return marker;
};

const runsOf = (paragraph: PmNode, start: number, first: boolean) => {
	const decorations: Decoration[] = first
		? []
		: [Decoration.widget(start, lead, { side: -1, key: "lead" })];
	paragraph.forEach((child, offset) => {
		if (child.marks.some(isBlockComponentMark)) return;
		const from = start + offset;
		decorations.push(Decoration.inline(from, from + child.nodeSize, RUN));
	});
	return decorations;
};

const decorate = (doc: PmNode) => {
	const decorations: Decoration[] = [];
	doc.descendants((node, pos, _parent, index) => {
		if (node.type !== schema.nodes.paragraph) return !node.isTextblock;
		if (hostsBlockComponent(node))
			decorations.push(...runsOf(node, pos + 1, index === 0));
		return false;
	});
	return DecorationSet.create(doc, decorations);
};

const affects = (doc: PmNode, set: DecorationSet, from: number, to: number) => {
	const start = Math.max(0, from - 1);
	const end = Math.min(doc.content.size, to + 1);
	if (set.find(start, end).length) return true;
	let hosts = false;
	doc.nodesBetween(start, end, (node) => {
		if (node.isTextblock && hostsBlockComponent(node)) hosts = true;
		return !hosts && !node.isTextblock;
	});
	return hosts;
};

export const blockComponentRuns = () =>
	new Plugin<DecorationSet>({
		key: runsKey,
		state: {
			init: (_, state) => decorate(state.doc),
			apply: (tr, set, _old, state) => {
				if (!tr.docChanged) return set;
				const mapped = set.map(tr.mapping, tr.doc);
				return touched(tr).some(([from, to]) =>
					affects(tr.doc, mapped, from, to),
				)
					? decorate(state.doc)
					: mapped;
			},
		},
		props: { decorations: (state) => runsKey.getState(state) },
	});
