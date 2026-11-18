import { PluginKey } from "prosemirror-state";

export type ContextOpen = { pos: number; x: number; y: number };
export type SlashRequest = { slash: number; hit?: number };
export type ContextRequest = { context: ContextOpen };

export type ChromeRequest =
	| "link"
	| "emoji"
	| "block"
	| "inspect"
	| "reveal"
	| "insert-below"
	| "insert-above"
	| SlashRequest
	| ContextRequest
	| null;

export const chromeKey = new PluginKey<ChromeRequest>("chromeRequest");
