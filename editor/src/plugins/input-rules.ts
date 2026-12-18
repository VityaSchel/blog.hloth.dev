import { InputRule, inputRules } from "prosemirror-inputrules";
import type { EditorState, Transaction } from "prosemirror-state";
import type {
	Attrs,
	MarkType,
	Node as PmNode,
	NodeType,
} from "prosemirror-model";
import { canJoin, findWrapping } from "prosemirror-transform";
import { schema } from "../mdx-doc/schema";
import { chromeKey } from "./chrome";
import { definitionAround } from "../footnotes";

type Build = (
	state: EditorState,
	match: RegExpMatchArray,
	start: number,
	end: number,
) => Transaction | null;

const blockRule = (pattern: RegExp, build: Build) =>
	new InputRule(pattern, (state, match, start, end) =>
		definitionAround(state.doc.resolve(start)) !== null
			? null
			: build(state, match, start, end),
	);

const textblockRule = (
	pattern: RegExp,
	type: NodeType,
	attrs: (match: RegExpMatchArray) => Attrs | null = () => null,
) =>
	blockRule(pattern, (state, match, start, end) => {
		const $start = state.doc.resolve(start);
		if (
			!$start
				.node(-1)
				.canReplaceWith($start.index(-1), $start.indexAfter(-1), type)
		)
			return null;
		return state.tr
			.delete(start, end)
			.setBlockType(start, start, type, attrs(match));
	});

const wrappingRule = (
	pattern: RegExp,
	type: NodeType,
	attrs: (match: RegExpMatchArray) => Attrs | null = () => null,
) =>
	blockRule(pattern, (state, match, start, end) => {
		const tr = state.tr.delete(start, end);
		const range = tr.doc.resolve(start).blockRange();
		const wrapping = range && findWrapping(range, type, attrs(match));
		if (!range || !wrapping) return null;
		tr.wrap(range, wrapping);
		const before = tr.doc.resolve(start - 1).nodeBefore;
		if (before?.type === type && canJoin(tr.doc, start - 1)) tr.join(start - 1);
		return tr;
	});

const thematicBreak = blockRule(
	/^(?:---|[—–]-)$/,
	(state, _match, start, end) => {
		const $start = state.doc.resolve(start);
		if (
			$start.parent.type !== schema.nodes.paragraph ||
			$start.parent.content.size !== end - start
		)
			return null;
		return state.tr.replaceRangeWith(
			$start.before(),
			$start.after(),
			schema.nodes.thematicBreak.create(),
		);
	},
);

const markRule = (pattern: RegExp, delimiter: number, type: MarkType) =>
	new InputRule(
		pattern,
		(state, match, _start, end) => {
			const text = match[1];
			if (!text) return null;
			const to = end - (delimiter - 1);
			const from = to - text.length;
			const mark = type.create();
			const nodes: PmNode[] = [];
			state.doc
				.slice(from, to)
				.content.forEach((node) =>
					nodes.push(node.mark(mark.addToSet(node.marks))),
				);
			return state.tr
				.replaceWith(from - delimiter, end, nodes)
				.removeStoredMark(type);
		},
		{ inCodeMark: false },
	);

const inlineMarks = [
	markRule(/\*\*([^*]+)\*\*$/, 2, schema.marks.strong),
	markRule(/(?:^|[^*])\*([^*]+)\*$/, 1, schema.marks.emphasis),
	markRule(/`([^`]+)`$/, 1, schema.marks.code),
	markRule(/~~([^~]+)~~$/, 2, schema.marks.strikethrough),
];

const slashMenu = blockRule(
	/(?:^|[\s.,;!?)\]"'»”’…])\/$/,
	(state, match, start, end) => {
		const at = start + match[0].length - 1;
		if (state.doc.resolve(at).parent.type !== schema.nodes.paragraph)
			return null;
		return state.tr.insertText("/", at, end).setMeta(chromeKey, { slash: at });
	},
);

export const editorInputRules = () =>
	inputRules({
		rules: [
			textblockRule(/^(#{1,6})\s$/, schema.nodes.heading, (match) => ({
				depth: match[1].length,
			})),
			wrappingRule(/^\s*([-+*])\s$/, schema.nodes.list, () => ({
				ordered: false,
			})),
			wrappingRule(/^(\d+)\.\s$/, schema.nodes.list, (match) => ({
				ordered: true,
				start: Number(match[1]),
			})),
			wrappingRule(/^\s*>\s$/, schema.nodes.blockquote),
			textblockRule(/^(?:```|“`)$/, schema.nodes.codeBlock),
			thematicBreak,
			slashMenu,
			...inlineMarks,
		],
	});
