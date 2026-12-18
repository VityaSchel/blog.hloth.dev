import { Plugin, type Transaction } from "prosemirror-state";
import { Mapping, RemoveMarkStep } from "prosemirror-transform";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import { smartBlock } from "../mdx-doc/glyphs";
import { touched } from "./touched";
import { replaceDifference } from "../save/adopt";

type Restore = { from: number; to: number; source: string };

const remainder = (transactions: readonly Transaction[], index: number) => {
	const mapping = new Mapping();
	for (const tr of transactions.slice(index + 1))
		mapping.appendMapping(tr.mapping);
	return mapping;
};

const changes = (transactions: readonly Transaction[]) => {
	const ranges: [number, number][] = [];
	const restores: Restore[] = [];
	transactions.forEach((tr, index) => {
		const rest = remainder(transactions, index);
		for (const [from, to] of touched(tr))
			ranges.push([rest.map(from, -1), rest.map(to, 1)]);
		tr.steps.forEach((step, at) => {
			if (
				!(step instanceof RemoveMarkStep) ||
				step.mark.type !== schema.marks.glyph
			)
				return;
			const after = tr.mapping.slice(at + 1);
			const from = rest.map(after.map(step.from, 1), 1);
			const to = rest.map(after.map(step.to, -1), -1);
			if (to > from)
				restores.push({ from, to, source: String(step.mark.attrs.source) });
		});
	});
	return { ranges, restores };
};

const restore = (tr: Transaction, { from, to, source }: Restore) => {
	const text = tr.doc.textBetween(from, to);
	if (text.length !== to - from) return;
	const marks = tr.doc.resolve(from + 1).marks();
	tr.replaceWith(from, to, schema.text(source.repeat(to - from), marks));
};

const textblocksIn = (doc: PmNode, ranges: [number, number][]) => {
	const blocks = new Map<number, PmNode>();
	for (const [from, to] of ranges)
		doc.nodesBetween(
			Math.max(0, Math.min(from, to)),
			Math.min(doc.content.size, Math.max(from, to)),
			(node, pos) => {
				if (!node.isTextblock) return true;
				blocks.set(pos, node);
				return false;
			},
		);
	return [...blocks].sort(([a], [b]) => b - a);
};

const smarten = (tr: Transaction, pos: number, node: PmNode) => {
	const next = smartBlock(node);
	if (next !== node) replaceDifference(tr, pos + 1, node, next);
};

export const smartTypography = () =>
	new Plugin({
		appendTransaction: (transactions, _before, state) => {
			if (!transactions.some((tr) => tr.docChanged)) return null;
			if (transactions.some((tr) => tr.getMeta("composition") !== undefined))
				return null;
			const { ranges, restores } = changes(transactions);
			const tr = state.tr;
			for (const item of restores.sort((a, b) => b.from - a.from))
				restore(tr, item);
			const mapped = ranges.map(([from, to]): [number, number] => [
				tr.mapping.map(from, -1),
				tr.mapping.map(to, 1),
			]);
			for (const [pos, node] of textblocksIn(tr.doc, mapped))
				smarten(tr, pos, node);
			return tr.docChanged ? tr : null;
		},
	});
