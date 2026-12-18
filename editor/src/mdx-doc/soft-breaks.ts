import type { Node as PmNode } from "prosemirror-model";
import { sourceInline } from "./glyphs";
import { schema } from "./schema";

const LEAF = "\u0000";

const flat = (nodes: readonly PmNode[]) =>
	nodes.map((node) => (node.isText ? node.text! : LEAF)).join("");

const sharedEnds = (shown: string, next: string) => {
	let head = 0;
	while (
		head < Math.min(shown.length, next.length) &&
		shown[head] === next[head]
	)
		head += 1;
	let tail = 0;
	const room = Math.min(shown.length, next.length) - head;
	while (tail < room && shown.at(-1 - tail) === next.at(-1 - tail)) tail += 1;
	return { head, tail };
};

const breaksKept = (before: string, next: string) => {
	const { head, tail } = sharedEnds(before.replaceAll("\n", " "), next);
	const kept = new Set<number>();
	for (let index = 0; index < before.length; index += 1) {
		if (before[index] !== "\n") continue;
		if (index < head) kept.add(index);
		else if (index >= before.length - tail)
			kept.add(index - before.length + next.length);
	}
	return kept;
};

const withBreaks = (node: PmNode, start: number, kept: Set<number>) => {
	let text = node.text!;
	for (const index of kept)
		if (index >= start && index < start + text.length)
			text = `${text.slice(0, index - start)}\n${text.slice(index - start + 1)}`;
	return text === node.text ? node : schema.text(text, node.marks);
};

export const keepSoftBreaks = (
	previous: PmNode | null | undefined,
	nodes: PmNode[],
): PmNode[] => {
	const old: PmNode[] = [];
	previous?.forEach((node) => old.push(node));
	const before = flat(sourceInline(old));
	if (!before.includes("\n")) return nodes;
	const kept = breaksKept(before, flat(nodes));
	if (!kept.size) return nodes;
	let at = 0;
	return nodes.map((node) => {
		const start = at;
		at += node.isText ? node.text!.length : 1;
		return node.isText ? withBreaks(node, start, kept) : node;
	});
};
