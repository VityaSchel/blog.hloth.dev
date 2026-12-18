import type { PhrasingContent } from "mdast";
import { parseMdx } from "../processor";
import { span } from "./edits";

const REFERENCE = /&(?:#x[\da-f]{1,6}|#\d{1,7}|[a-z][a-z\d]{0,31});/iy;

const referenceAt = (raw: string, index: number) => {
	REFERENCE.lastIndex = index;
	return REFERENCE.exec(raw)?.[0] ?? null;
};

const characters = new Map<string, string>();

const decoded = (reference: string) => {
	let character = characters.get(reference);
	if (character === undefined) {
		const [block] = parseMdx(`x${reference}x`).children;
		const text = block?.type === "paragraph" ? block.children[0] : null;
		character = text?.type === "text" ? text.value.slice(1, -1) : reference;
		characters.set(reference, character);
	}
	return character;
};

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
		const reference = referenceAt(raw, index);
		if (reference && decoded(reference) === char) {
			offsets.push(start + index);
			index += reference.length;
			continue;
		}
		if (raw[index] !== char && raw[index] === "\\" && raw[index + 1] === char)
			index += 1;
		if (raw[index] !== char) return null;
		offsets.push(start + index);
		index += 1;
		if (char === "\n")
			while (/[\t >]/.test(raw[index] ?? "") && raw[index] !== value[at + 1])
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

export const sourceMap = (children: PhrasingContent[], source: string) => {
	let text = "";
	const offsets: number[] = [];
	const edges = new Map<number, number[]>();
	const edge = (offset: number) => {
		if (offset >= 0)
			edges.set(text.length, [...(edges.get(text.length) ?? []), offset]);
	};
	const walk = (nodes: PhrasingContent[]) => {
		for (const node of nodes) {
			const { start, end } = span(node);
			edge(start);
			if (node.type === "text" || node.type === "inlineCode") {
				const found = nodeOffsets(node, source);
				text += node.value;
				for (let index = 0; index < node.value.length; index += 1)
					offsets.push(found ? found[index] : -1);
			} else if ("children" in node) walk(node.children);
			edge(end);
		}
	};
	walk(children);
	return { text, offsets, edges };
};

export type SourceMap = ReturnType<typeof sourceMap>;

export const offsetsAt = ({ offsets, edges }: SourceMap, index: number) => {
	const before = offsets[index - 1] ?? -1;
	return [
		...new Set([
			before < 0 ? -1 : before + 1,
			offsets[index] ?? -1,
			...(edges.get(index) ?? []),
		]),
	].filter((offset) => offset >= 0);
};
