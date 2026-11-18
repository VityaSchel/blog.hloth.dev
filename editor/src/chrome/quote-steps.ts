import {
	TextSelection,
	type Command,
	type EditorState,
	type Selection,
} from "prosemirror-state";
import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import { liftTarget } from "prosemirror-transform";
import { schema } from "../mdx-doc/schema";
import { repeat } from "./command-chain";

const { blockquote, list, listItem, paragraph } = schema.nodes;

export const inQuote = ($pos: ResolvedPos) =>
	$pos.depth > 1 && $pos.node(-1).type === blockquote;

const isQuote = (node: PmNode) => node.type === blockquote;

const quoteRange = ({ $from, $to }: Selection) => {
	const range = $from.blockRange($to, isQuote);
	if (range || !inQuote($from)) return range;
	return $from.blockRange($from.doc.resolve($from.end(-1)), isQuote);
};

export const liftOutOfQuote: Command = (state, dispatch) => {
	const range = quoteRange(state.selection);
	const target = range && liftTarget(range);
	if (!range || target === null) return false;
	dispatch?.(state.tr.lift(range, target));
	return true;
};

export const quotedBlock = ($pos: ResolvedPos) => {
	for (let depth = $pos.depth - 1; depth > 0; depth -= 1) {
		const type = $pos.node(depth).type;
		if (type === blockquote) return true;
		if (type !== list && type !== listItem) return false;
	}
	return false;
};

export const leaveQuotes: Command = repeat(liftOutOfQuote, (state) =>
	inQuote(state.selection.$from),
);

const quoteScope = (state: EditorState) => {
	const { $from, $to } = state.selection;
	const quote = $from.node(-1);
	let plain = true;
	quote.forEach((child) => {
		if (child.type !== paragraph) plain = false;
	});
	if (!plain || $to.pos > $from.end(-1)) return { $from, $to };
	const start = $from.start(-1);
	const end = $from.end(-1);
	return {
		$from: state.doc.resolve(start + 1),
		$to: state.doc.resolve(end - 1),
	};
};

export const leaveQuote: Command = (state, dispatch) => {
	const { $from, $to } = quoteScope(state);
	const range = $from.blockRange($to, isQuote);
	const target = range && liftTarget(range);
	if (!range || target === null) return false;
	const tr = state.tr.lift(range, target);
	const selection = TextSelection.create(
		tr.doc,
		tr.mapping.map($from.pos),
		tr.mapping.map($to.pos),
	);
	dispatch?.(tr.setSelection(selection).scrollIntoView());
	return true;
};
