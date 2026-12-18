import type { LucideIcon } from "@lucide/svelte";
import type { Command, EditorState } from "prosemirror-state";
import type { Platform } from "blog.hloth.dev-shared/src/shortcut-format";

export const SCOPES = [
	"text",
	"code",
	"blocks",
	"cell",
	"cell-selection",
	"menu",
	"field",
	"panel",
	"dialog",
	"upload-card",
	"carousel-item",
	"carousel-list",
	"title",
	"component",
] as const;

export type Scope = (typeof SCOPES)[number];

export const SHEET_GROUPS = [
	"Editing",
	"Blocks",
	"Formatting",
	"Insert",
	"Tables",
	"Carousel",
	"Uploads",
	"Panels",
	"App",
] as const;

export type SheetGroup = (typeof SHEET_GROUPS)[number];

export type CommandEntry = {
	id: string;
	label: string;
	keys: string[];
	nonMacKeys?: string[];
	when: Scope[];
	group: SheetGroup;
	icon?: LucideIcon;
	run?: Command;
	enabled?: (state: EditorState) => boolean;
};

export const keysOn = (entry: CommandEntry, platform: Platform) =>
	platform === "mac"
		? entry.keys
		: [...entry.keys, ...(entry.nonMacKeys ?? [])];
