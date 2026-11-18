import { Selection, type Command } from "prosemirror-state";
import type { Node as PmNode, ResolvedPos } from "prosemirror-model";
import { setBlockType, wrapIn } from "prosemirror-commands";
import { wrapInList } from "prosemirror-schema-list";
import { schema } from "../mdx-doc/schema";
import {
	codeToParagraphs,
	containerOf,
	inListItem,
	leaveLists,
	setOrdering,
	toCode,
} from "./convert-steps";
import { chain } from "./command-chain";
import {
	leaveQuote,
	leaveQuotes,
	liftOutOfQuote,
	quotedBlock,
} from "./quote-steps";

export type StyleTarget =
	| { kind: "paragraph" }
	| { kind: "heading"; depth: number }
	| { kind: "list"; ordered: boolean }
	| { kind: "quote" }
	| { kind: "code" };

const { blockquote, codeBlock, heading, list, listItem, paragraph } =
	schema.nodes;

export const styleKeyOf = ($pos: ResolvedPos): string => {
	const block = $pos.parent;
	if (block.type === codeBlock) return "codeBlock";
	if (block.type === heading) return `heading${block.attrs.depth}`;
	if (!block.isTextblock) return "paragraph";
	const container = containerOf($pos);
	if (container === listItem)
		return $pos.node(-2).attrs.ordered ? "orderedList" : "bulletList";
	if (container === blockquote) return "blockquote";
	return "paragraph";
};

export const styleKeyAt = (doc: PmNode, pos: number) =>
	styleKeyOf(Selection.near(doc.resolve(pos + 1)).$from);

const asParagraph = setBlockType(paragraph);

export const listHere =
	(ordered: boolean): Command =>
	(state, dispatch, view) =>
		inListItem(state)
			? setOrdering(ordered)(state, dispatch, view)
			: wrapInList(list, { ordered, start: ordered ? 1 : null })(
					state,
					dispatch,
					view,
				);

const unwrap: Partial<Record<string, Command>> = {
	codeBlock: codeToParagraphs,
	blockquote: leaveQuote,
	bulletList: leaveLists,
	orderedList: leaveLists,
};

const apply = (target: StyleTarget): Command => {
	switch (target.kind) {
		case "paragraph":
			return asParagraph;
		case "heading":
			return setBlockType(heading, { depth: target.depth });
		case "code":
			return chain(leaveQuotes, toCode);
		case "quote":
			return chain(asParagraph, wrapIn(blockquote));
		case "list":
			return chain(asParagraph, listHere(target.ordered));
	}
};

export const targetKey = (target: StyleTarget) => {
	switch (target.kind) {
		case "heading":
			return `heading${target.depth}`;
		case "list":
			return target.ordered ? "orderedList" : "bulletList";
		case "quote":
			return "blockquote";
		case "code":
			return "codeBlock";
		default:
			return "paragraph";
	}
};

const keepCaret =
	(command: Command): Command =>
	(state, dispatch, view) =>
		command(
			state,
			dispatch &&
				((tr) =>
					dispatch(
						state.selection.empty && !tr.selection.empty
							? tr.setSelection(
									Selection.near(tr.doc.resolve(tr.selection.from)),
								)
							: tr,
					)),
			view,
		);

const converting =
	(target: StyleTarget): Command =>
	(state, dispatch, view) => {
		const current = styleKeyOf(state.selection.$from);
		const wanted = targetKey(target);
		const leave = unwrap[current];
		if (current === wanted)
			return leave && target.kind !== "code"
				? leave(state, dispatch, view)
				: false;
		const listSwitch =
			target.kind === "list" &&
			(current === "bulletList" || current === "orderedList");
		if (listSwitch) return setOrdering(target.ordered)(state, dispatch, view);
		if (target.kind === "quote" && quotedBlock(state.selection.$from))
			return liftOutOfQuote(state, dispatch, view);
		return chain(leave ?? (() => false), apply(target))(state, dispatch, view);
	};

export const convertTo = (target: StyleTarget): Command =>
	keepCaret(converting(target));
