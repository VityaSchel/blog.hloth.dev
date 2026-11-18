import type { Command, EditorState } from "prosemirror-state";
import type { Mark } from "prosemirror-model";
import { schema } from "../mdx-doc/schema";
import type { LucideIcon } from "@lucide/svelte";
import Code from "@lucide/svelte/icons/code";
import Highlighter from "@lucide/svelte/icons/highlighter";
import Keyboard from "@lucide/svelte/icons/keyboard";

export type InlineStyleKey = "code" | "mark" | "kbd";

type InlineStyle = {
	key: InlineStyleKey;
	label: string;
	icon: LucideIcon;
	shortcut?: string;
	create: () => Mark;
	matches: (mark: Mark) => boolean;
};

export const inlineStyles: InlineStyle[] = [
	{
		key: "code",
		label: "Code",
		icon: Code,
		shortcut: "⌘E",
		create: () => schema.marks.code.create(),
		matches: (mark) => mark.type === schema.marks.code,
	},
	{
		key: "mark",
		label: "Highlight",
		icon: Highlighter,
		shortcut: "⌘⇧H",
		create: () => schema.marks.jsx.create({ name: "mark", attributes: [] }),
		matches: (mark) =>
			mark.type === schema.marks.jsx && mark.attrs.name === "mark",
	},
	{
		key: "kbd",
		label: "Key",
		icon: Keyboard,
		create: () => schema.marks.jsx.create({ name: "kbd", attributes: [] }),
		matches: (mark) =>
			mark.type === schema.marks.jsx && mark.attrs.name === "kbd",
	},
];

const marksAt = (state: EditorState): readonly Mark[] => {
	const { empty, $from, from, to } = state.selection;
	if (empty) return state.storedMarks ?? $from.marks();
	const found: Mark[] = [];
	state.doc.nodesBetween(from, to, (node) => {
		if (node.isText) found.push(...node.marks);
	});
	return found;
};

export const activeInlineStyle = (
	state: EditorState,
): InlineStyle | undefined => {
	const marks = marksAt(state);
	return inlineStyles.find((style) => marks.some(style.matches));
};

export const setInlineStyle =
	(key: InlineStyleKey | null): Command =>
	(state, dispatch) => {
		const { from, to, empty } = state.selection;
		if (empty) return false;
		const tr = state.tr;
		state.doc.nodesBetween(from, to, (node, pos) => {
			if (!node.isText) return;
			for (const mark of node.marks)
				if (inlineStyles.some((style) => style.matches(mark)))
					tr.removeMark(
						Math.max(from, pos),
						Math.min(to, pos + node.nodeSize),
						mark,
					);
		});
		const style = inlineStyles.find((candidate) => candidate.key === key);
		if (style) tr.addMark(from, to, style.create());
		dispatch?.(tr);
		return true;
	};
