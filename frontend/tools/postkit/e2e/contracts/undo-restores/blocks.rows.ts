import type { Page } from "@playwright/test";
import { settleFrames } from "../../helpers/editor";
import type { UndoRow } from "../run";
import { press } from "../keys";
import { enterBlockMode, extend } from "../block-selection/page";

const cut = async (page: Page) => {
	await page.keyboard.press(
		process.platform === "darwin" ? "Meta+KeyX" : "Control+KeyX",
	);
	await settleFrames(page);
};

export const rows: UndoRow[] = [
	{
		name: "block · ⌫",
		fixture: "blocks",
		remove: async (page) => {
			await enterBlockMode(page, "Second paragraph");
			await press(page, "block.delete");
		},
	},
	{
		name: "range · ⌦",
		fixture: "blocks",
		remove: async (page) => {
			await enterBlockMode(page, "First paragraph");
			await extend(page, "block.extendDown", 2);
			await press(page, "block.delete", { index: 1 });
		},
	},
	{
		name: "range · cut",
		fixture: "blocks",
		remove: async (page) => {
			await enterBlockMode(page, "Third paragraph");
			await extend(page, "block.extendDown", 1);
			await cut(page);
		},
	},
	{
		name: "component · ⌫",
		fixture: "blocks",
		remove: async (page) => {
			await enterBlockMode(page, "A callout with some prose");
			await extend(page, "block.extendUp", 1);
			await press(page, "block.delete");
		},
	},
	{
		name: "component · cut",
		fixture: "blocks",
		remove: async (page) => {
			await enterBlockMode(page, "A callout with some prose");
			await extend(page, "block.extendUp", 1);
			await cut(page);
		},
	},
];
