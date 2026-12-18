import type { EditorView } from "prosemirror-view";
import { insertables, type InsertGroup, type Insertable } from "./insertables";
import {
	dropEmptyParagraph,
	emptyParagraphAtCaret,
	insertAfterBlock,
} from "./blocks";
import { insertEmoji } from "./component-commands";
import { schema } from "../mdx-doc/schema";
import { emojiManifest } from "blog.hloth.dev-shared/src/emoji-manifest.generated";
import type { EmojiEntry } from "blog.hloth.dev-shared/src/emojis";

export { stepLabel } from "./palette-list";

export const clearSlash = (view: EditorView, before?: () => void) => {
	before?.();
	const emptied = before ? emptyParagraphAtCaret(view.state) : null;
	return (withCaret = false) => {
		if (emptied)
			dropEmptyParagraph(emptied, withCaret)(view.state, view.dispatch);
	};
};

export const placeEmoji = (view: EditorView, code: string, below: boolean) => {
	if (below && !emptyParagraphAtCaret(view.state))
		insertAfterBlock(schema.nodes.paragraph.create())(
			view.state,
			view.dispatch,
		);
	insertEmoji(code)(view.state, view.dispatch);
	view.focus();
};

export const rankInsertable = (value: string, query: string) => {
	const needle = query.trim().toLowerCase();
	const text = value.toLowerCase();
	if (text.startsWith(needle)) return 3;
	if (text.split(/\s+/).some((word) => word.startsWith(needle))) return 2;
	const at = text.indexOf(needle);
	return at < 0 ? 0 : 1 - at / (text.length + 1);
};

const scoreEmoji = (entry: EmojiEntry, query: string) =>
	Math.max(
		rankInsertable(entry.code, query),
		rankInsertable(entry.file.replace(/\.[^.]+$/, ""), query) * 0.9,
	);

export const filterEmoji = (query: string): EmojiEntry[] => {
	if (!query.trim()) return emojiManifest;
	return emojiManifest
		.map((entry) => ({ entry, score: scoreEmoji(entry, query) }))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.map(({ entry }) => entry);
};

const CONFIDENT = 1.5;

export const scoreItem = (item: Insertable, query: string) =>
	Math.max(
		rankInsertable(item.label, query),
		...item.keywords.map((keyword) => rankInsertable(keyword, query) * 0.9),
	);

type Scored = { item: Insertable; score: number };

const scoredGroups = (query: string) =>
	insertables.map((group) => ({
		label: group.label,
		scored: group.items
			.map((item): Scored => ({ item, score: scoreItem(item, query) }))
			.filter((entry) => entry.score > 0)
			.sort((a, b) => b.score - a.score),
	}));

export const rankGroups = (query: string): InsertGroup[] =>
	scoredGroups(query)
		.filter((group) => group.scored.length)
		.sort((a, b) => b.scored[0].score - a.scored[0].score)
		.map(({ label, scored }) => ({
			label,
			items: scored.map((entry) => entry.item),
		}));

export const filterInsertables = (query: string): Insertable[] =>
	rankGroups(query).flatMap((group) => group.items);

export const rankFlat = (query: string): Insertable[] =>
	scoredGroups(query)
		.flatMap((group) => group.scored)
		.sort((a, b) => b.score - a.score)
		.map((entry) => entry.item);

const bestScore = (query: string) =>
	Math.max(
		0,
		...insertables.flatMap((group) =>
			group.items.map((item) => scoreItem(item, query)),
		),
	);

export const confidentMatch = (query: string) =>
	query.trim() !== "" && bestScore(query) >= CONFIDENT;

export const fuzzyOnly = (query: string) => {
	if (!query.trim()) return false;
	const best = bestScore(query);
	return best > 0 && best < CONFIDENT;
};
