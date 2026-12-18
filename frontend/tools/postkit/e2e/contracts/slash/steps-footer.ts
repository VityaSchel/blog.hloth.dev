import { expect, type Page } from "@playwright/test";
import { settleFrames } from "../../helpers/editor";
import type { ContractContext } from "../../helpers/contract-types";
import {
	erase,
	expectClosed,
	expectOpen,
	freshLine,
	highlighted,
	palette,
	typeKeys,
} from "./page";

const footerLeft = (page: Page) =>
	palette(page)
		.locator("[data-slot=command-footer-left]")
		.evaluate((element) => ({
			text: element.textContent ?? "",
			fits: element.scrollWidth <= element.clientWidth,
		}));

const visibleHints = (page: Page) =>
	palette(page)
		.locator("[data-hint]")
		.evaluateAll((hints) =>
			hints
				.filter((hint) => getComputedStyle(hint).display !== "none")
				.map((hint) => hint.getAttribute("data-hint")),
		);

const expectDescription = async (page: Page, text: string) => {
	await settleFrames(page);
	expect(await footerLeft(page)).toEqual({ text, fits: true });
};

export const footerDescription = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/ta");
	await expectDescription(page, "3 × 3, header row");
	await erase(page, 2);
	await typeKeys(page, "img");
	await expectDescription(page, "Any photo, re-encoded as AVIF");
	await erase(page, 3);
	for (let step = 0; step < 30; step += 1) {
		await page.keyboard.press("ArrowDown");
		if ((await highlighted(page).getAttribute("aria-label")) === "Carousel")
			break;
	}
	await expect(highlighted(page)).toHaveAccessibleName("Carousel");
	await expectDescription(page, "Images or videos in a strip");
};

export const emptyFooter = async (context: ContractContext) => {
	const { page } = context;
	await freshLine(context);
	await typeKeys(page, "/tax");
	await expectOpen(page, 0);
	expect(await visibleHints(page)).toEqual(["close"]);
};

export const missedPathStaysClosed = async (context: ContractContext) => {
	const { page } = context;
	const lists = page.locator(".postkit-content ul");
	const before = await lists.count();
	await freshLine(context);
	await typeKeys(page, "Binaries live in /usr/bin");
	await expectClosed(page);
	for (let step = 0; step < 6; step += 1)
		await page.keyboard.press("ArrowLeft");
	await settleFrames(page);
	await expectClosed(page);
	await page.keyboard.press("Enter");
	await settleFrames(page);
	await expect(lists).toHaveCount(before);
	await expect(
		page.locator(".postkit-content p", { hasText: /^Binaries live in \/u$/ }),
	).toHaveCount(1);
};
