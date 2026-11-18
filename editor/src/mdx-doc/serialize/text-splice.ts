import type { PhrasingContent, RootContent } from "mdast";
import type { Node as PmNode } from "prosemirror-model";
import { parseMdx } from "../processor";
import { blocksFrom } from "../from-mdast";
import { nodeHash } from "../hash";
import { sourceText } from "../glyphs";
import { span } from "./edits";

type Change = { from: number; to: number; inserted: string };

const ESCAPABLE = /[\\`*_[\]<>{}~&|]/g;

const codeOffset = (raw: string, value: string) => {
	const lead = /^`+/.exec(raw)?.[0].length ?? 0;
	for (const offset of [lead, lead + 1])
		if (raw.slice(offset, offset + value.length) === value) return offset;
	return -1;
};

const charOffsets = (raw: string, value: string, start: number) => {
	const offsets: number[] = [];
	let index = 0;
	for (let at = 0; at < value.length; at += 1) {
		const char = value[at];
		if (raw[index] !== char && raw[index] === "\\" && raw[index + 1] === char)
			index += 1;
		if (raw[index] !== char) return null;
		offsets.push(start + index);
		index += 1;
		if (char === "\n")
			while (/[\t ]/.test(raw[index] ?? "") && raw[index] !== value[at + 1])
				index += 1;
	}
	return offsets;
};

const nodeOffsets = (
	node: Extract<PhrasingContent, { type: "text" | "inlineCode" }>,
	source: string,
) => {
	const { start, end } = span(node);
	if (start < 0) return null;
	const raw = source.slice(start, end);
	if (node.type === "text") return charOffsets(raw, node.value, start);
	const offset = codeOffset(raw, node.value);
	return offset < 0
		? null
		: Array.from(
				{ length: node.value.length },
				(_, index) => start + offset + index,
			);
};

const sourceMap = (children: PhrasingContent[], source: string) => {
	let text = "";
	const offsets: number[] = [];
	const walk = (nodes: PhrasingContent[]) => {
		for (const node of nodes) {
			if (node.type === "text" || node.type === "inlineCode") {
				const found = nodeOffsets(node, source);
				text += node.value;
				for (let index = 0; index < node.value.length; index += 1)
					offsets.push(found ? found[index] : -1);
			} else if ("children" in node) walk(node.children);
		}
	};
	walk(children);
	return { text, offsets };
};

const changesBetween = (before: string, after: string): Change[] => {
	const limit = Math.min(before.length, after.length);
	let prefix = 0;
	while (prefix < limit && before[prefix] === after[prefix]) prefix += 1;
	let suffix = 0;
	while (
		suffix < limit - prefix &&
		before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
	)
		suffix += 1;
	const delta = after.length - before.length;
	const changes: Change[] = [];
	const removed = before.length - suffix - prefix;
	const added = after.length - suffix - prefix;
	const lowest =
		removed === 0 || added === 0 ? Math.max(0, prefix - 32) : prefix;
	for (let at = prefix; at >= lowest; at -= 1) {
		const to = at + removed;
		if (before.slice(to) === after.slice(to + delta))
			changes.push({ from: at, to, inserted: after.slice(at, at + added) });
	}
	return changes;
};

const offsetsAt = (offsets: number[], index: number) => {
	const before = offsets[index - 1] ?? -1;
	return [
		...new Set([before < 0 ? -1 : before + 1, offsets[index] ?? -1]),
	].filter((offset) => offset >= 0);
};

type Reparse = (slice: string) => PmNode | null;

export const spliceText = (
	textNode: PmNode,
	expected: PmNode,
	children: PhrasingContent[],
	source: string,
	range: { from: number; to: number },
	reparse: Reparse,
): string | null => {
	const { text: before, offsets } = sourceMap(children, source);
	const after = sourceText(textNode);
	if (before === after) return null;
	const target = nodeHash(expected);
	for (const change of changesBetween(before, after))
		for (const start of offsetsAt(offsets, change.from))
			for (const end of offsetsAt(offsets, change.to)) {
				if (end < start || start < range.from || end > range.to) continue;
				const escaped = change.inserted.replace(ESCAPABLE, "\\$&");
				for (const inserted of new Set([change.inserted, escaped])) {
					const slice =
						source.slice(range.from, start) +
						inserted +
						source.slice(end, range.to);
					const parsed = reparse(slice);
					if (parsed && nodeHash(parsed) === target) return slice;
				}
			}
	return null;
};

export const parseBlock = (text: string): PmNode | null => {
	try {
		const tree = parseMdx(text);
		if (tree.children.length !== 1) return null;
		return blocksFrom(tree.children, { source: text })[0] ?? null;
	} catch {
		return null;
	}
};

export const spliceTextBlock = (
	node: PmNode,
	mdast: RootContent,
	source: string,
): string | null => {
	if (mdast.type !== "paragraph" && mdast.type !== "heading") return null;
	const { start, end } = span(mdast);
	if (start < 0) return null;
	return spliceText(
		node,
		node,
		mdast.children,
		source,
		{ from: start, to: end },
		parseBlock,
	);
};
