import type { Command } from "prosemirror-state";
import type { LucideIcon } from "@lucide/svelte";
import Bold from "@lucide/svelte/icons/bold";
import Code from "@lucide/svelte/icons/code";
import Highlighter from "@lucide/svelte/icons/highlighter";
import Italic from "@lucide/svelte/icons/italic";
import Link from "@lucide/svelte/icons/link";
import Strikethrough from "@lucide/svelte/icons/strikethrough";
import { redo, undo } from "prosemirror-history";
import { chainCommands, exitCode } from "prosemirror-commands";
import { inlineCommands } from "../../commands";
import { styleByKey } from "../../chrome/styles";
import {
	always,
	insertHardBreak,
	focusToolbar,
	openLinkEditor,
	toggleInlineStyle,
} from "../text-commands";
import type { CommandEntry } from "../types";

const mark = (
	id: string,
	label: string,
	keys: string,
	run: Command,
	icon: LucideIcon,
): CommandEntry => ({
	id: `mark.${id}`,
	label,
	icon,
	keys: [keys],
	when: ["text"],
	group: "Formatting",
	run,
});

const style = (id: string, styleKey: string, keys: string): CommandEntry => {
	const { label, icon, command } = styleByKey(styleKey);
	return {
		id: `style.${id}`,
		label,
		icon,
		keys: [keys],
		when: ["text"],
		group: "Formatting",
		run: always(command),
	};
};

const headings = [1, 2, 3, 4, 5, 6].map((depth) =>
	style(`heading${depth}`, `heading${depth}`, `Mod-Alt-${depth}`),
);

export const textEntries: CommandEntry[] = [
	{
		id: "history.undo",
		label: "Undo",
		keys: ["Mod-z"],
		when: ["text"],
		group: "Editing",
		run: undo,
	},
	{
		id: "history.redo",
		label: "Redo",
		keys: ["Mod-Shift-z"],
		nonMacKeys: ["Mod-y"],
		when: ["text"],
		group: "Editing",
		run: always(redo),
	},
	{
		id: "text.softBreak",
		label: "Soft break",
		keys: ["Shift-Enter"],
		when: ["text"],
		group: "Editing",
		run: chainCommands(exitCode, insertHardBreak),
	},
	mark("bold", "Bold", "Mod-b", inlineCommands.strong, Bold),
	mark("italic", "Italic", "Mod-i", inlineCommands.emphasis, Italic),
	mark(
		"strikethrough",
		"Strikethrough",
		"Mod-Shift-x",
		inlineCommands.strikethrough,
		Strikethrough,
	),
	mark("code", "Inline code", "Mod-e", always(toggleInlineStyle("code")), Code),
	mark(
		"highlight",
		"Highlight",
		"Mod-Shift-h",
		always(toggleInlineStyle("mark")),
		Highlighter,
	),
	mark("link", "Link", "Mod-k", openLinkEditor, Link),
	style("paragraph", "paragraph", "Mod-Alt-0"),
	...headings,
	style("orderedList", "orderedList", "Mod-Shift-7"),
	style("bulletList", "bulletList", "Mod-Shift-8"),
	style("quote", "blockquote", "Mod-Shift-9"),
	style("codeBlock", "codeBlock", "Mod-Shift-e"),
	{
		id: "toolbar.focus",
		label: "Focus toolbar",
		keys: ["Ctrl-Mod-t", "Alt-F10"],
		when: ["text"],
		group: "Panels",
		run: focusToolbar,
	},
];
