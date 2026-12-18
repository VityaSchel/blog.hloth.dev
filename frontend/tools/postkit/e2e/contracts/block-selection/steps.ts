import { expect } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { visibleToastCounts } from "../../helpers/toast-watch";
import { hoverBlockStart } from "../../helpers/real-post";
import { caretAt } from "../../helpers/contract-page";
import { press, pressKeys } from "../keys";
import type { ContractContext } from "../run";
import {
	announced,
	blockOf,
	caretOffset,
	enterBlockMode,
	extend,
	PIECES,
	selectionType,
	texts,
} from "./page";

const SECOND =
	"Second paragraph with **bold** text and a [link](https://blog.hloth.dev).";
const THIRD = "Third paragraph closes the prose.";
const LIST = "- First item\n- Second item";

export const escapeReturns = async ({
	page,
	before,
	readDisk,
}: ContractContext) => {
	await caretAt(page, "a few plain");
	const caret = await page.evaluate(() =>
		window.__postkit!.view.state.selection.toJSON(),
	);
	await page.keyboard.press("Escape");
	await expect.poll(() => selectionType(page)).toBe("block");
	await press(page, "block.exit");
	await expect.poll(() => selectionType(page)).toBe("text");
	expect(await caretOffset(page)).toEqual({
		empty: true,
		text: "First paragraph with a few plain words.",
		offset: "First paragraph with a few plain".length,
	});
	await page.keyboard.press("Escape");
	await settleFrames(page);
	await press(page, "block.exit");
	expect(
		await page.evaluate(() => window.__postkit!.view.state.selection.toJSON()),
	).toEqual(caret);
	await page.keyboard.type("X");
	await waitForSaved(page);
	await expect
		.poll(readDisk)
		.toBe(before.replace("few plain words", "few plainX words"));
};

export const countOnHandle = async ({ page }: ContractContext) => {
	await enterBlockMode(page, "Second paragraph");
	await extend(page, "block.extendDown", 2);
	expect(await texts(page)).toHaveLength(3);
	await expect(page.locator(PIECES)).toHaveCount(3);
	await expect.poll(() => announced(page)).toBe("3 blocks selected");
	await hoverBlockStart(page, blockOf(page, "Second paragraph"));
	await expect(
		page.getByRole("button", { name: "Block actions, 3 blocks selected" }),
	).toBeVisible();
	await expect(
		page.locator("[data-postkit-handle] [data-count='3']"),
	).toBeVisible();
};

export const deleteUndoRedo = async ({
	page,
	before,
	readDisk,
}: ContractContext) => {
	const deleted = before.replace(`${SECOND}\n\n${THIRD}\n\n${LIST}\n\n`, "");
	await enterBlockMode(page, "Second paragraph");
	await extend(page, "block.extendDown", 2);
	const toasts = await visibleToastCounts(page);
	await press(page, "block.delete");
	await expect.poll(() => announced(page)).toBe("Deleted 3 blocks");
	await waitForSaved(page);
	await expect.poll(readDisk).toBe(deleted);
	const pill = page.locator(".postkit-status");
	await expect(pill).not.toHaveText(/couldn't|elsewhere|out of sync|saving/i);
	await press(page, "history.undo");
	await waitForSaved(page);
	await expect.poll(readDisk).toBe(before);
	await press(page, "history.redo");
	await waitForSaved(page);
	await expect.poll(readDisk).toBe(deleted);
	await press(page, "history.undo");
	await waitForSaved(page);
	await expect.poll(readDisk).toBe(before);
	expect(await toasts.read(), "no toast for a deletion").toEqual([0]);
};

export const selectAllTwice = async ({ page }: ContractContext) => {
	await caretAt(page, "Third paragraph");
	await pressKeys(page, "Mod-a");
	await settleFrames(page);
	expect(await selectionType(page)).toBe("text");
	await press(page, "block.selectAll");
	await expect.poll(() => selectionType(page)).toBe("block");
	const all = await texts(page);
	expect(all[0]).toBe("First heading");
	expect(all.at(-1)).toContain("Last paragraph");
	await page.keyboard.type("x");
	await settleFrames(page);
	expect(await texts(page), "typing on every block changes nothing").toEqual(
		all,
	);
	await press(page, "block.exit");
	await expect.poll(() => selectionType(page)).toBe("text");
	await page.keyboard.type("Y");
	await expect(blockOf(page, "Third paragraph")).toContainText("Y");
};

export const moveTwoUp = async ({
	page,
	before,
	readDisk,
}: ContractContext) => {
	await caretAt(page, "Third paragraph");
	await press(page, "block.moveUp", { prevented: false });
	await settleFrames(page);
	expect(
		await page.evaluate(() => window.__contractKey?.defaultPrevented),
		"in text ⇧⌘↑ keeps its native select-to-start",
	).toBe(false);
	expect(await selectionType(page)).toBe("text");
	expect(await readDisk()).toBe(before);
	await enterBlockMode(page, "Third paragraph");
	await extend(page, "block.extendUp", 1);
	await press(page, "block.moveUp");
	expect(await texts(page)).toEqual([
		"Second paragraph with bo",
		"Third paragraph closes t",
	]);
	await waitForSaved(page);
	await expect
		.poll(readDisk)
		.toBe(
			before.replace(
				`First paragraph with a few plain words.\n\n${SECOND}\n\n${THIRD}`,
				`${SECOND}\n\n${THIRD}\n\nFirst paragraph with a few plain words.`,
			),
		);
};
