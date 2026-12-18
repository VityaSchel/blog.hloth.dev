import type { Command } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { LucideIcon } from "@lucide/svelte";
import Pilcrow from "@lucide/svelte/icons/pilcrow";
import { textStyles } from "./styles";
import { wrapperTargets } from "./wrapper-commands";

export type TurnIntoEntry = {
	key: string;
	label: string;
	icon: LucideIcon;
	command?: string;
	run?: Command;
};

const COMMANDS: Record<string, string> = {
	paragraph: "style.paragraph",
	heading1: "style.heading1",
	heading2: "style.heading2",
	heading3: "style.heading3",
	heading4: "style.heading4",
	heading5: "style.heading5",
	heading6: "style.heading6",
	bulletList: "style.bulletList",
	orderedList: "style.orderedList",
	blockquote: "style.quote",
	codeBlock: "style.codeBlock",
};

export const blockTurnInto: TurnIntoEntry[] = textStyles.map(
	({ key, label, icon, command }) => ({
		key,
		label,
		icon,
		command: COMMANDS[key],
		run: command,
	}),
);

const paragraphs: TurnIntoEntry = {
	key: "paragraphs",
	label: "Paragraphs",
	icon: Pilcrow,
};

export const wrapperTurnInto = (node: PmNode): TurnIntoEntry[] =>
	wrapperTargets(node).map(
		(key) => blockTurnInto.find((entry) => entry.key === key) ?? paragraphs,
	);
