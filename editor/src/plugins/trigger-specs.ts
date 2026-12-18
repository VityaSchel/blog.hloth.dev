import type { EditorState } from "prosemirror-state";
import { schema } from "../mdx-doc/schema";
import { definitionAround } from "../footnotes";
import { filterEmoji, filterInsertables, fuzzyOnly } from "../chrome/palette";
import { followSlashWith } from "./chrome";

export type TriggerName = "slash" | "emoji";

export type TriggerSpec = {
	char: string;
	allowed: (state: EditorState, at: number) => boolean;
	accepts: (query: string) => boolean;
	opensClosed?: (query: string) => boolean;
	eraseEndsDismissal?: boolean;
};

export const OBJECT = "￼";

const EMOJI_MISS = 2;

export const SLASH_MISSES = 2;

const SLASH_AFTER = /[\s.,;!?)\]"'»”’…]/;

export const longestHit = (
	query: string,
	matches: (query: string) => boolean,
) => {
	for (let length = query.length; length > 0; length -= 1)
		if (matches(query.slice(0, length))) return length;
	return 0;
};

const misses = (query: string, matches: (query: string) => boolean) =>
	query.length - longestHit(query, matches);

const slashMatches = (query: string) => filterInsertables(query).length > 0;

const emojiMatches = (query: string) => filterEmoji(query).length > 0;

followSlashWith((query, slash, lastHit) => {
	if (query === null || /^\s/.test(query)) return null;
	if (slashMatches(query)) return { slash, hit: query.length };
	if (/\s/.test(query) || query.length - lastHit > SLASH_MISSES) return null;
	return { slash, hit: lastHit };
});

export const slashAccepts = (query: string) => {
	if (/^\s/.test(query) || query.includes(OBJECT)) return false;
	if (slashMatches(query)) return true;
	return !/\s/.test(query) && misses(query, slashMatches) <= SLASH_MISSES;
};

export const emojiAccepts = (query: string) =>
	!/[\s￼]/.test(query) &&
	(emojiMatches(query) || misses(query, emojiMatches) < EMOJI_MISS);

export const emojiHit = (query: string) =>
	emojiMatches(query) ? query.length : longestHit(query, emojiMatches);

export const slashHit = (query: string) =>
	slashMatches(query) ? query.length : longestHit(query, slashMatches);

const codeMarked = (state: EditorState, at: number) =>
	schema.marks.code.isInSet(state.doc.nodeAt(at)?.marks ?? []) !== undefined;

const slashAllowed = (state: EditorState, at: number) => {
	const $at = state.doc.resolve(at);
	const { parent, parentOffset } = $at;
	if (parent.type !== schema.nodes.paragraph) return false;
	if (definitionAround($at) !== null || codeMarked(state, at)) return false;
	if (parentOffset === 0) return true;
	return SLASH_AFTER.test(
		parent.textBetween(parentOffset - 1, parentOffset, undefined, OBJECT),
	);
};

const emojiAllowed = (state: EditorState, at: number) => {
	const $at = state.doc.resolve(at);
	const { parent } = $at;
	if (!parent.isTextblock || parent.type.spec.code) return false;
	if (codeMarked(state, at)) return false;
	if (!parent.canReplaceWith($at.index(), $at.index(), schema.nodes.emoji))
		return false;
	const before = $at.nodeBefore;
	if (!before || before.type === schema.nodes.hardBreak) return true;
	return before.isText && /\s$/.test(before.text ?? "");
};

export const triggerSpecs: Record<TriggerName, TriggerSpec> = {
	slash: {
		char: "/",
		allowed: slashAllowed,
		accepts: slashAccepts,
		opensClosed: (query) => !fuzzyOnly(query),
		eraseEndsDismissal: true,
	},
	emoji: { char: ":", allowed: emojiAllowed, accepts: emojiAccepts },
};
