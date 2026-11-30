import { expect } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import type { ContractContext } from "../../helpers/contract-types";
import {
	erase,
	expectClosed,
	expectOpen,
	freshLine,
	highlighted,
	options,
	palette,
	slashAt,
	stepUntil,
	typeKeys,
} from "./page";

const ALL_ROWS = 23;

export const eraseBack = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/hea");
	await expectOpen(page, 6);
	await erase(page, 3);
	await expectOpen(page, ALL_ROWS);
	await expect(palette(page).getByText("Media", { exact: true })).toBeVisible();
};

export const eraseSlash = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/");
	await expectOpen(page);
	await erase(page, 1);
	await expectClosed(page);
	await typeKeys(page, "/");
	await expectOpen(page, ALL_ROWS);
};

export const leftAndRight = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/ima");
	await expectOpen(page);
	const slash = await slashAt(page);
	await stepUntil(page, "ArrowLeft", (head) => head <= slash);
	await expectClosed(page);
	await stepUntil(page, "ArrowRight", (head) => head > slash);
	await expectOpen(page);
	await stepUntil(page, "ArrowRight", (head) => head >= slash + 4);
	await expect(highlighted(page)).toHaveAccessibleName("Image");
};

export const escapeThenType = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/ta");
	await expectOpen(page);
	await page.keyboard.press("Escape");
	await expectClosed(page);
	await typeKeys(page, "x");
	await expectClosed(page);
	await expect(
		page.locator(".postkit-content p", { hasText: "/tax" }),
	).toHaveCount(1);
	await erase(page, 1);
	await expectOpen(page);
};

export const confidentOnly = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/t");
	await expect(highlighted(page)).toHaveAccessibleName("Table");
	await typeKeys(page, "m");
	await expect(highlighted(page)).toHaveCount(0);
	await page.keyboard.press("Enter");
	await settleFrames(page);
	await expectClosed(page);
	await expect(page.locator(".postkit-content table")).toHaveCount(0);
	await expect(
		page.locator(".postkit-content p", { hasText: /^\/tm$/ }),
	).toHaveCount(1);
};

export const activeDescendant = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/");
	await expect(highlighted(page)).toHaveCount(0);
	await page.keyboard.press("ArrowDown");
	await settleFrames(page);
	const id = await highlighted(page).getAttribute("id");
	expect(id).toBeTruthy();
	await expect(page.locator(".postkit-content")).toHaveAttribute(
		"aria-activedescendant",
		id!,
	);
	await expect(page.locator(".postkit-content")).toHaveAttribute(
		"aria-controls",
		(await palette(page).getByRole("listbox").getAttribute("id"))!,
	);
};

export const missesClose = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/tax");
	await expectOpen(page, 0);
	await typeKeys(page, "z");
	await expectOpen(page, 0);
	await typeKeys(page, "z");
	await expectClosed(page);
	await typeKeys(page, "z");
	await expectClosed(page);
	await erase(page, 6);
	await expectOpen(page, ALL_ROWS);
	expect(await options(page).count()).toBe(ALL_ROWS);
	await waitForSaved(page);
};
