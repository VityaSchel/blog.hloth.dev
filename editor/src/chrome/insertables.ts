import type { Command } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { LucideIcon } from "@lucide/svelte";
import Minus from "@lucide/svelte/icons/minus";
import Superscript from "@lucide/svelte/icons/superscript";
import Table from "@lucide/svelte/icons/table";
import { insertFootnote } from "../footnotes";
import { blockRows, mediaRows } from "./insertable-media";
import { textRows } from "./insertable-text";
import { dividerNode, tableNode } from "./insert-nodes";

export type UploadAs =
	"image" | "video" | "carousel" | "gallery" | "panorama" | "inline";
export type Placement = "nest" | "top";

export type Insertable = {
	id: string;
	icon: LucideIcon;
	label: string;
	description: string;
	verb: string;
	trigger?: string;
	command?: string;
	keywords: string[];
} & (
	| {
			kind: "upload";
			accept: "image" | "video" | "media";
			multiple: boolean;
			as: UploadAs;
	  }
	| { kind: "emoji" }
	| { kind: "command"; run: Command }
	| {
			kind: "block";
			placement: Placement;
			create: () => PmNode;
			select?: boolean;
	  }
);

export type InsertGroup = { label: string; items: Insertable[] };

const table: Insertable = {
	kind: "block",
	id: "table",
	icon: Table,
	label: "Table",
	description: "3 × 3, header row",
	verb: "Insert",
	keywords: ["tbl", "grid"],
	placement: "top",
	create: tableNode,
};

const divider: Insertable = {
	kind: "block",
	id: "divider",
	icon: Minus,
	label: "Divider",
	description: "Horizontal rule",
	verb: "Insert",
	trigger: "---",
	keywords: ["hr", "---", "rule", "line"],
	placement: "top",
	create: dividerNode,
};

const footnote: Insertable = {
	kind: "command",
	id: "footnote",
	icon: Superscript,
	label: "Footnote",
	description: "Numbered note at the end",
	verb: "Insert",
	keywords: ["fn", "ref"],
	run: insertFootnote,
};

export const insertables: InsertGroup[] = [
	{ label: "Media", items: mediaRows },
	{ label: "Blocks", items: blockRows },
	{ label: "Text", items: [...textRows, table, divider, footnote] },
];

export const allInsertables = insertables.flatMap((group) => group.items);
