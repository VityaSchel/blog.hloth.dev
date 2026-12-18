import { expect, type Page } from "@playwright/test";
import { settleFrames } from "../../helpers/editor";
import { selectionType } from "../block-selection/page";
import { pressKeys } from "../keys";
import type { ContractContext } from "../run";
import { TEXTS, type AlbumKind } from "./source";
import {
	DROP_LINE,
	gapBetween,
	itemsOf,
	MARKER,
	MENU,
	openVariant,
	PREVIEW,
} from "./page";

export const REASON = "Only images and videos can share an album";
export const LABEL = { carousel: "Carousel", gallery: "Gallery" } as const;

export const toGap = (page: Page) => () =>
	gapBetween(page, TEXTS.closing, TEXTS.last);

export const droppedAtGap = (page: Page, count: number) => async () => {
	await expect(page.locator(PREVIEW)).toHaveAttribute(
		"data-postkit-item-preview",
		String(count),
	);
	if (count > 1)
		await expect(page.locator(PREVIEW)).toContainText(`${count} items`);
	await expect(
		page.locator(DROP_LINE),
		"the drop line marks the gap",
	).toBeVisible();
	await expect(page.locator(MARKER)).toHaveCount(0);
};

export const hit = (page: Page, kind: AlbumKind, index: number) => {
	const item = itemsOf(page, kind).nth(index);
	return kind === "carousel" ? item.locator("img").first() : item;
};

export const click = async (
	page: Page,
	kind: AlbumKind,
	index: number,
	modifier?: "Shift" | "ControlOrMeta",
) => {
	const target = hit(page, kind, index);
	await target.scrollIntoViewIfNeeded();
	await target.click({
		position: { x: 40, y: 40 },
		modifiers: modifier ? [modifier] : [],
	});
	await settleFrames(page);
};

export const open = ({ page, readDisk }: ContractContext, kind: AlbumKind) =>
	openVariant(page, kind, readDisk);

export const openTurnInto = async (page: Page) => {
	await expect.poll(() => selectionType(page)).toBe("block");
	await pressKeys(page, "Mod-/");
	const menu = page.locator(MENU);
	await expect(menu).toBeVisible();
	await expect(menu.getByText("2 blocks", { exact: true })).toBeVisible();
	await menu.getByRole("menuitem", { name: /^Turn into/ }).hover();
	await expect(page.getByRole("menu", { name: "Turn into" })).toBeVisible();
};
