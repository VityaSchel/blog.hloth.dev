import type { Page } from "@playwright/test";
import type { ContractAction } from "../run";
import { press } from "../keys";
import { caretOffset, selectionType, texts } from "./page";

const SECOND = "Second paragraph";

const selectsOnly = (text: string) => async (page: Page) => {
	const now = await texts(page);
	if (now.length !== 1 || !now[0].startsWith(text))
		throw new Error(`expected only "${text}" selected, got ${now.join(" | ")}`);
};

const caretIn = (text: string, edge: "start" | "end") => async (page: Page) => {
	if ((await selectionType(page)) === "block")
		throw new Error("block mode did not end");
	const caret = await caretOffset(page);
	const offset = edge === "start" ? 0 : caret.text.length;
	if (!caret.empty || !caret.text.startsWith(text) || caret.offset !== offset)
		throw new Error(
			`expected the caret at the ${edge} of "${text}", got ${JSON.stringify(caret)}`,
		);
};

const flatList = async (page: Page) => {
	const nested = await page.locator(".postkit-content li ul").count();
	if (nested) throw new Error("⇧Tab left the item nested");
	await selectsOnly("Second item")(page);
};

export const keyActions: ContractAction[] = [
	{
		name: "↓ steps to the next block",
		at: SECOND,
		prepare: async () => undefined,
		shortcut: "block.next",
		effect: selectsOnly("Third paragraph"),
	},
	{
		name: "↑ steps to the previous block",
		at: SECOND,
		prepare: async () => undefined,
		shortcut: "block.previous",
		effect: selectsOnly("First paragraph"),
	},
	{
		name: "← puts the caret at the start",
		at: SECOND,
		prepare: async () => undefined,
		shortcut: "block.caretStart",
		effect: caretIn(SECOND, "start"),
	},
	{
		name: "→ puts the caret at the end",
		at: SECOND,
		prepare: async () => undefined,
		shortcut: "block.caretEnd",
		effect: caretIn(SECOND, "end"),
	},
	{
		name: "↵ edits the block at its end",
		at: SECOND,
		prepare: async () => undefined,
		shortcut: "block.settings",
		effect: caretIn(SECOND, "end"),
	},
	{
		name: "⇧Tab outdents an indented item",
		at: "Second item",
		prepare: (page) => press(page, "block.indent"),
		shortcut: "block.outdent",
		effect: flatList,
	},
];
