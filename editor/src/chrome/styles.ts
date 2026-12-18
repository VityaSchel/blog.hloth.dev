import type { Command, EditorState } from "prosemirror-state";
import type { LucideIcon } from "@lucide/svelte";
import Pilcrow from "@lucide/svelte/icons/pilcrow";
import Heading1 from "@lucide/svelte/icons/heading-1";
import Heading2 from "@lucide/svelte/icons/heading-2";
import Heading3 from "@lucide/svelte/icons/heading-3";
import Heading4 from "@lucide/svelte/icons/heading-4";
import Heading5 from "@lucide/svelte/icons/heading-5";
import Heading6 from "@lucide/svelte/icons/heading-6";
import List from "@lucide/svelte/icons/list";
import ListOrdered from "@lucide/svelte/icons/list-ordered";
import TextQuote from "@lucide/svelte/icons/text-quote";
import SquareCode from "@lucide/svelte/icons/square-code";
import { convertTo, styleKeyOf, targetKey, type StyleTarget } from "./convert";

type TextStyle = {
	key: string;
	label: string;
	icon: LucideIcon;
	shortcut?: string;
	command: Command;
};

const headingIcons = [
	Heading1,
	Heading2,
	Heading3,
	Heading4,
	Heading5,
	Heading6,
];

const style = (
	label: string,
	icon: LucideIcon,
	target: StyleTarget,
	shortcut?: string,
): TextStyle => ({
	key: targetKey(target),
	label,
	icon,
	shortcut,
	command: convertTo(target),
});

const heading = (depth: number): TextStyle =>
	style(
		`Heading ${depth}`,
		headingIcons[depth - 1],
		{ kind: "heading", depth },
		`⌘⌥${depth}`,
	);

export const textStyles: TextStyle[] = [
	style("Paragraph", Pilcrow, { kind: "paragraph" }, "⌘⌥0"),
	...[1, 2, 3, 4, 5, 6].map(heading),
	style("Bulleted list", List, { kind: "list", ordered: false }),
	style("Numbered list", ListOrdered, { kind: "list", ordered: true }),
	style("Quote", TextQuote, { kind: "quote" }),
	style("Code block", SquareCode, { kind: "code" }),
];

export const styleByKey = (key: string) =>
	textStyles.find((entry) => entry.key === key) ?? textStyles[0];

export const currentStyle = (state: EditorState) =>
	styleByKey(styleKeyOf(state.selection.$from));
