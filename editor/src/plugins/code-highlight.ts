import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { fnv1a } from "../mdx-doc/hash";

import type { HighlightBlock, HighlightResult, HighlightResults } from "../api";

const codeHighlightKey = new PluginKey<DecorationSet>("codeHighlight");

const cache = new Map<string, HighlightResult>();
const inFlight = new Set<string>();
const keyOf = (node: PmNode) =>
	`${node.attrs.lang ?? ""}\0${fnv1a(node.textContent)}`;

const emptyLine = () => {
	const marker = document.createElement("span");
	marker.className = "postkit-code-empty";
	return marker;
};

const lineDecorations = (node: PmNode, start: number) => {
	let offset = start;
	return node.textContent.split("\n").map((line) => {
		const from = offset;
		offset += line.length + 1;
		return line
			? Decoration.inline(from, from + line.length, {
					class: "postkit-code-line",
				})
			: Decoration.widget(from, emptyLine, { side: -1, key: "empty" });
	});
};

const decorate = (doc: PmNode): DecorationSet => {
	const decorations: Decoration[] = [];
	doc.descendants((node, pos) => {
		if (node.type.name !== "codeBlock") return !node.isTextblock;
		const highlight = cache.get(keyOf(node));
		decorations.push(
			Decoration.node(
				pos,
				pos + node.nodeSize,
				{},
				{ pre: highlight?.pre ?? "" },
			),
		);
		decorations.push(...lineDecorations(node, pos + 1));
		for (const token of highlight?.tokens ?? [])
			decorations.push(
				Decoration.inline(pos + 1 + token.from, pos + 1 + token.to, {
					style: token.style,
				}),
			);
		return false;
	});
	return DecorationSet.create(doc, decorations);
};

const missing = (doc: PmNode) => {
	const blocks: HighlightBlock[] = [];
	doc.descendants((node) => {
		if (node.type.name !== "codeBlock") return !node.isTextblock;
		const key = keyOf(node);
		if (
			!cache.has(key) &&
			!inFlight.has(key) &&
			!blocks.some((block) => block.key === key)
		)
			blocks.push({
				key,
				code: node.textContent,
				lang: node.attrs.lang as string | null,
			});
		return false;
	});
	return blocks;
};

const fetchHighlights = async (view: EditorView, blocks: HighlightBlock[]) => {
	for (const block of blocks) inFlight.add(block.key);
	const highlights = await fetch("/_editor/highlight", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ blocks }),
	})
		.then((response) =>
			response.ok ? (response.json() as Promise<HighlightResults>) : null,
		)
		.catch(() => null);
	for (const block of blocks) inFlight.delete(block.key);
	if (!highlights) return;
	for (const result of highlights.results) cache.set(result.key, result);
	if (!view.isDestroyed)
		view.dispatch(view.state.tr.setMeta(codeHighlightKey, "refresh"));
};

export const codeHighlight = () => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	return new Plugin<DecorationSet>({
		key: codeHighlightKey,
		state: {
			init: (_, state) => decorate(state.doc),
			apply: (tr, set, _old, state) =>
				tr.docChanged || tr.getMeta(codeHighlightKey)
					? decorate(state.doc)
					: set,
		},
		view: (view) => {
			const schedule = () => {
				clearTimeout(timer);
				timer = setTimeout(() => {
					const blocks = missing(view.state.doc);
					if (blocks.length) void fetchHighlights(view, blocks);
				}, 250);
			};
			schedule();
			return {
				update: (_view, previous) => {
					if (previous.doc !== view.state.doc) schedule();
				},
				destroy: () => clearTimeout(timer),
			};
		},
		props: { decorations: (state) => codeHighlightKey.getState(state) },
	});
};
