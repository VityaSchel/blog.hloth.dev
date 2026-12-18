import type { LucideIcon } from "@lucide/svelte";
import Heading1 from "@lucide/svelte/icons/heading-1";
import Heading2 from "@lucide/svelte/icons/heading-2";
import Heading3 from "@lucide/svelte/icons/heading-3";
import Heading4 from "@lucide/svelte/icons/heading-4";
import Heading5 from "@lucide/svelte/icons/heading-5";
import Heading6 from "@lucide/svelte/icons/heading-6";
import List from "@lucide/svelte/icons/list";
import ListOrdered from "@lucide/svelte/icons/list-ordered";
import SquareCode from "@lucide/svelte/icons/square-code";
import TextQuote from "@lucide/svelte/icons/text-quote";
import type { Node as PmNode } from "prosemirror-model";
import type { Insertable } from "./insertables";
import { codeNode, headingNode, listNode, quoteNode } from "./insert-nodes";

const ICONS = [Heading1, Heading2, Heading3, Heading4, Heading5, Heading6];

const TITLES = [
	"Section title",
	"Subsection title",
	"Minor title",
	"Small title",
	"Smaller title",
	"Smallest title",
];

const text = (
	id: string,
	icon: LucideIcon,
	label: string,
	description: string,
	trigger: string,
	command: string,
	keywords: string[],
	create: () => PmNode,
): Insertable => ({
	kind: "block",
	id,
	icon,
	label,
	description,
	verb: "Insert",
	trigger,
	command,
	keywords,
	placement: "nest",
	create,
});

const heading = (depth: number) =>
	text(
		`heading${depth}`,
		ICONS[depth - 1],
		`Heading ${depth}`,
		TITLES[depth - 1],
		`${"#".repeat(depth)} `,
		`style.heading${depth}`,
		[`h${depth}`, "title"],
		headingNode(depth),
	);

export const textRows: Insertable[] = [
	...[1, 2, 3, 4, 5, 6].map(heading),
	text(
		"bulletList",
		List,
		"Bulleted list",
		"Unordered items",
		"- ",
		"style.bulletList",
		["ul", "bullet"],
		listNode(false),
	),
	text(
		"orderedList",
		ListOrdered,
		"Numbered list",
		"1. 2. 3.",
		"1. ",
		"style.orderedList",
		["ol", "ordered"],
		listNode(true),
	),
	text(
		"quote",
		TextQuote,
		"Quote",
		"Blockquote",
		"> ",
		"style.quote",
		["blockquote"],
		quoteNode,
	),
	text(
		"codeBlock",
		SquareCode,
		"Code block",
		"Fenced code",
		"```",
		"style.codeBlock",
		["code", "pre", "fence"],
		codeNode,
	),
];
