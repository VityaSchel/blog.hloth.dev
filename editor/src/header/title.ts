import { Schema, type Node as PmNode } from "prosemirror-model";
import { EditorState, type Command } from "prosemirror-state";
import { keymap } from "prosemirror-keymap";
import { history, redo, undo } from "prosemirror-history";
import { toggleMark } from "prosemirror-commands";
import { InputRule, inputRules, undoInputRule } from "prosemirror-inputrules";
import { titleSegments } from "blog.hloth.dev-shared/src/title-formatter";
import { titlePlaceholder } from "./title-placeholder";

export const titleSchema = new Schema({
	nodes: { doc: { content: "text*" }, text: {} },
	marks: {
		emphasis: {
			inclusive: false,
			parseDOM: [{ tag: "em" }, { tag: "i" }, { tag: "span.italic" }],
			toDOM: () => [
				"span",
				{ class: "optical-sizing-none font-serif font-semibold italic" },
				0,
			],
		},
	},
});

const emphasis = titleSchema.marks.emphasis;

export const titleDoc = (title: string): PmNode =>
	titleSchema.nodes.doc.create(
		null,
		titleSegments(title)
			.filter((segment) => segment.text)
			.map((segment) =>
				titleSchema.text(
					segment.text,
					segment.emphasized ? [emphasis.create()] : [],
				),
			),
	);

export const titleString = (doc: PmNode): string => {
	let out = "";
	doc.forEach((node) => {
		const text = (node.text ?? "").replace(/[\r\n]+/g, " ");
		const start = text.length - text.trimStart().length;
		const end = text.trimEnd().length;
		out +=
			emphasis.isInSet(node.marks) && start < end
				? `${text.slice(0, start)}*${text.slice(start, end)}*${text.slice(end)}`
				: text;
	});
	return out;
};

const runAround = (state: EditorState, pos: number) => {
	for (const { node, offset } of [
		state.doc.childBefore(pos),
		state.doc.childAfter(pos),
	])
		if (node && emphasis.isInSet(node.marks))
			return { from: offset, to: offset + node.nodeSize };
	return null;
};

export const toggleEmphasis: Command = (state, dispatch, view) => {
	const { empty, from } = state.selection;
	const run = empty ? runAround(state, from) : null;
	if (!run) return toggleMark(emphasis)(state, dispatch, view);
	dispatch?.(state.tr.removeMark(run.from, run.to, emphasis));
	return true;
};

const emphasisRule = new InputRule(/\*([^*]+)\*$/, (state, match, start, end) =>
	state.tr.replaceWith(
		start,
		end,
		titleSchema.text(match[1], [emphasis.create()]),
	),
);

export const titleState = (title: string, onSubmit: () => boolean) =>
	EditorState.create({
		doc: titleDoc(title),
		plugins: [
			history(),
			titlePlaceholder(),
			inputRules({ rules: [emphasisRule] }),
			keymap({
				"Mod-i": toggleEmphasis,
				"Mod-z": undo,
				"Shift-Mod-z": redo,
				Backspace: undoInputRule,
				Enter: onSubmit,
				"Shift-Enter": onSubmit,
				Escape: onSubmit,
			}),
		],
	});
