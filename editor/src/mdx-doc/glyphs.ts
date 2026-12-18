import { Fragment, Mark, type Node as PmNode } from "prosemirror-model";
import { retext } from "retext";
import smartypants from "retext-smartypants";
import { schema } from "./schema";
import { GLYPHS, glyphSpans, type Glyph } from "./glyph-spans";

const quotes = retext().use(smartypants, {
	ellipses: false,
	dashes: false,
	backticks: false,
});
const symbols = retext().use(smartypants, { quotes: false });

type Run = { source: string; marks: readonly Mark[]; code: boolean };
type Piece = PmNode | Run;

const glyphOf = (node: PmNode) => schema.marks.glyph.isInSet(node.marks);

export const sourceOf = (node: PmNode): string => {
	const text = node.text ?? "";
	const mark = glyphOf(node);
	if (!mark) return text;
	const source = String(mark.attrs.source);
	return Array.from(text, (char) => (GLYPHS.has(char) ? source : char)).join(
		"",
	);
};

export const sourceText = (node: PmNode): string => {
	if (node.isText) return sourceOf(node);
	let text = "";
	node.descendants((child) => {
		if (child.isText) text += sourceOf(child);
	});
	return text;
};

const plainMarks = (node: PmNode) =>
	schema.marks.glyph.removeFromSet(node.marks);

const piecesOf = (block: PmNode): Piece[] => {
	const pieces: Piece[] = [];
	block.forEach((child) => {
		if (!child.isText) {
			pieces.push(child);
			return;
		}
		const marks = plainMarks(child);
		const last = pieces.at(-1);
		if (last && !("type" in last) && Mark.sameSet(last.marks, marks))
			last.source += sourceOf(child);
		else
			pieces.push({
				source: sourceOf(child),
				marks,
				code: Boolean(schema.marks.code.isInSet(marks)),
			});
	});
	return pieces;
};

const cache = new Map<string, Glyph[][]>();

const glyphsOf = (runs: Run[]): Glyph[][] => {
	const key = JSON.stringify(runs.map((run) => [run.code, run.source]));
	const cached = cache.get(key);
	if (cached) return cached;
	let all = " ";
	const starts = runs.map((run) => {
		const start = all.length;
		all += run.code ? "A".repeat(run.source.length) : run.source;
		return start;
	});
	const quoted = quotes.processSync(all).toString();
	const glyphs = runs.map((run, index) => {
		if (run.code || quoted.length !== all.length) return [];
		const target = symbols
			.processSync(
				quoted.slice(starts[index], starts[index] + run.source.length),
			)
			.toString();
		return target === run.source ? [] : glyphSpans(run.source, target);
	});
	if (cache.size > 2000) cache.clear();
	cache.set(key, glyphs);
	return glyphs;
};

const textNodes = (run: Run, glyphs: Glyph[]): PmNode[] => {
	const nodes: PmNode[] = [];
	let at = 0;
	const plain = (to: number) => {
		if (to > at) nodes.push(schema.text(run.source.slice(at, to), run.marks));
	};
	for (const { from, to, glyph } of glyphs) {
		plain(from);
		const mark = schema.marks.glyph.create({
			source: run.source.slice(from, to),
		});
		nodes.push(schema.text(glyph, mark.addToSet(run.marks)));
		at = to;
	}
	plain(run.source.length);
	return nodes;
};

const smartContent = (block: PmNode): Fragment => {
	const pieces = piecesOf(block);
	const runs = pieces.filter((piece): piece is Run => !("type" in piece));
	const glyphs = glyphsOf(runs);
	let run = 0;
	const nodes = pieces.flatMap((piece) =>
		"type" in piece ? [piece] : textNodes(piece, glyphs[run++]),
	);
	return Fragment.fromArray(nodes);
};

export const smartBlock = (block: PmNode): PmNode => {
	if (!block.isTextblock || block.type.spec.code) return block;
	const content = smartContent(block);
	return content.eq(block.content) ? block : block.copy(content);
};

export const smartTree = (node: PmNode): PmNode => {
	if (node.isTextblock) return smartBlock(node);
	if (node.isLeaf || !node.childCount) return node;
	const children: PmNode[] = [];
	node.forEach((child) => children.push(smartTree(child)));
	return children.every((child, index) => child === node.child(index))
		? node
		: node.copy(Fragment.fromArray(children));
};

export const sourceInline = (nodes: PmNode[]): PmNode[] => {
	const out: PmNode[] = [];
	for (const node of nodes) {
		const next =
			node.isText && glyphOf(node)
				? schema.text(sourceOf(node), plainMarks(node))
				: node;
		const last = out.at(-1);
		if (last?.isText && next.isText && Mark.sameSet(last.marks, next.marks))
			out[out.length - 1] = schema.text(last.text! + next.text!, next.marks);
		else out.push(next);
	}
	return out;
};
