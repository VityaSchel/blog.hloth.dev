import type { Node as PmNode } from "prosemirror-model";
import type { LucideIcon } from "@lucide/svelte";
import Pilcrow from "@lucide/svelte/icons/pilcrow";
import { textStyles } from "./styles";
import { wrapperTargets } from "./wrapper-commands";

export type TurnIntoEntry = { key: string; label: string; icon: LucideIcon };

const KEYS = [
	"paragraph",
	"heading1",
	"heading2",
	"heading3",
	"bulletList",
	"orderedList",
	"blockquote",
	"codeBlock",
];

export const blockTurnInto = textStyles.filter((style) =>
	KEYS.includes(style.key),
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
