import type { MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { fromMdastAttributes, type JsxAttribute } from "../attributes";
import { attributeKey, attributeText } from "./attributes";
import { literalSplice } from "./literal-splice";

type Edit = { from: number; to: number; text: string };

export const span = (node: {
	position?: { start: { offset?: number }; end: { offset?: number } };
}) => ({
	start: node.position?.start.offset ?? -1,
	end: node.position?.end.offset ?? -1,
});

export const applyEdits = (
	source: string,
	start: number,
	end: number,
	edits: Edit[],
) => {
	let output = source.slice(start, end);
	for (const edit of [...edits].sort((a, b) => b.from - a.from))
		output =
			output.slice(0, edit.from - start) +
			edit.text +
			output.slice(edit.to - start);
	return output;
};

export const attributeEdits = (
	current: JsxAttribute[],
	mdast: MdxJsxFlowElement | MdxJsxTextElement,
	source: string,
	nameEnd: number,
): { edits: Edit[]; lastEnd: number } | null => {
	const edits: Edit[] = [];
	const originals = fromMdastAttributes(mdast.attributes);
	const positions = mdast.attributes.map(span);
	if (positions.some((position) => position.start < 0)) return null;
	const seen = new Set<string>();
	originals.forEach((original, index) => {
		const key = attributeKey(original);
		const replacement = current.find(
			(attribute) => attributeKey(attribute) === key,
		);
		const { start, end } = positions[index];
		if (!replacement) {
			edits.push({
				from: source.slice(0, start).trimEnd().length,
				to: end,
				text: "",
			});
			return;
		}
		seen.add(key);
		const text = attributeText(replacement);
		if (text !== attributeText(original))
			edits.push({
				from: start,
				to: end,
				text:
					literalSplice(source.slice(start, end), original, replacement) ??
					text,
			});
	});
	const lastEnd = positions.length
		? positions[positions.length - 1].end
		: nameEnd;
	const firstStart = positions.length ? positions[0].start : nameEnd;
	const separator = source.slice(nameEnd, firstStart).includes("\n")
		? source.slice(nameEnd, firstStart)
		: " ";
	const starts = new Map(
		originals.map((original, index) => [
			attributeKey(original),
			positions[index].start,
		]),
	);
	const anchorOf = (index: number) => {
		for (const attribute of current.slice(index + 1)) {
			const start = starts.get(attributeKey(attribute));
			if (start !== undefined && seen.has(attributeKey(attribute)))
				return start;
		}
		return null;
	};
	const inserts = new Map<number, string>();
	current.forEach((attribute, index) => {
		if (seen.has(attributeKey(attribute))) return;
		const before = anchorOf(index);
		const at = before ?? lastEnd;
		const text = attributeText(attribute);
		const piece = before === null ? separator + text : text + separator;
		inserts.set(at, (inserts.get(at) ?? "") + piece);
	});
	for (const [at, text] of inserts) edits.push({ from: at, to: at, text });
	return { edits, lastEnd };
};
