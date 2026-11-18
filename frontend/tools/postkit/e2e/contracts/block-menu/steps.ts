import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import type { ContractContext } from "../../helpers/contract-types";
import { pressKeys } from "../keys";
import { boxOf, enterBlockMode, texts } from "../block-selection/page";
import { hoverOn } from "../block-gutter/page";
import {
	FIRST,
	HEADING,
	SECOND,
	THIRD,
	gripMenu,
	menu,
	pressGrip,
	row,
	targetText,
} from "./page";

const expected = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, name), "utf8");

const diskIs = async (context: ContractContext, bytes: string) => {
	await waitForSaved(context.page);
	await expect.poll(context.readDisk).toBe(bytes);
};

const focusedLabel = (page: Page) =>
	page.evaluate(() => {
		const active = document.activeElement;
		return active?.getAttribute("role") === "menuitem"
			? (active.getAttribute("aria-label") ?? active.textContent ?? "").trim()
			: (active?.getAttribute("role") ?? active?.tagName ?? null);
	});

export const d1Probe = async (context: ContractContext) => {
	const { page } = context;
	await context.caretAt(FIRST);
	await pressKeys(page, "Mod-/");
	await expect(menu(page)).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(menu(page)).toBeHidden();
	await settleFrames(page);
	await gripMenu(page, HEADING);
	expect(await targetText(page)).toBe(HEADING);
	await row(menu(page), "Duplicate").click();
	await diskIs(context, await expected("blocks.duplicate-heading.mdx"));
};

export const mouseOpenThenArrow = async ({ page }: ContractContext) => {
	await gripMenu(page, SECOND);
	expect(await focusedLabel(page), "a mouse open focuses the menu").toBe(
		"menu",
	);
	await expect(menu(page).locator("[data-highlighted]")).toHaveCount(0);
	await page.keyboard.press("ArrowDown");
	await settleFrames(page);
	expect(await focusedLabel(page)).toMatch(/^Insert below/);
};

export const copyMdx = async ({ page }: ContractContext) => {
	await gripMenu(page, SECOND);
	await page.evaluate(() => {
		const holder = window as unknown as { __copied?: string };
		window.addEventListener(
			"copy",
			(event) => (holder.__copied = event.clipboardData?.getData("text/x-mdx")),
			{ once: true },
		);
	});
	await page.keyboard.press("Meta+c");
	await expect
		.poll(() =>
			page.evaluate(
				() => (window as unknown as { __copied?: string }).__copied,
			),
		)
		.toBe(await expected("blocks.second.mdx"));
};

export const escBackspace = async (context: ContractContext) => {
	const { page } = context;
	await gripMenu(page, SECOND);
	await page.keyboard.press("Escape");
	await expect(menu(page)).toBeHidden();
	await page.keyboard.press("Backspace");
	await diskIs(context, await expected("blocks.delete-second.mdx"));
};

export const escTypes = async (context: ContractContext) => {
	const { page } = context;
	await gripMenu(page, SECOND);
	await page.keyboard.press("Escape");
	await expect(menu(page)).toBeHidden();
	await page.keyboard.type("a");
	await diskIs(context, await expected("blocks.type-after-second.mdx"));
};

const rightClick = async (page: Page, text: string) => {
	const box = await boxOf(page, text);
	const point = { x: box.x + 120, y: box.y + box.height / 2 };
	await page.evaluate(() => {
		const holder = window as unknown as { __context?: boolean };
		window.addEventListener(
			"contextmenu",
			(event) => {
				holder.__context = event.defaultPrevented;
				event.preventDefault();
			},
			{ once: true },
		);
	});
	await page.mouse.click(point.x, point.y, { button: "right" });
	await settleFrames(page);
	const prevented = await page.evaluate(
		() => (window as unknown as { __context?: boolean }).__context,
	);
	return { point, prevented };
};

export const rightClickText = async ({ page, caretAt }: ContractContext) => {
	await caretAt(SECOND);
	const { prevented } = await rightClick(page, SECOND);
	expect(prevented, "the native menu stays on text").toBe(false);
	await expect(page.locator("[role=menu]")).toHaveCount(0);
};

export const rightClickSelected = async ({ page }: ContractContext) => {
	await enterBlockMode(page, SECOND);
	const { point, prevented } = await rightClick(page, SECOND);
	expect(prevented).toBe(true);
	await expect(menu(page)).toBeVisible();
	const box = (await menu(page).boundingBox())!;
	expect(Math.abs(box.x - point.x)).toBeLessThanOrEqual(2);
	expect(box.y - point.y).toBeGreaterThanOrEqual(0);
	expect(box.y - point.y).toBeLessThanOrEqual(8);
	expect(await targetText(page)).toContain(SECOND);
};

export const rangeRoute = async (context: ContractContext) => {
	const { page } = context;
	await enterBlockMode(page, FIRST);
	await page.keyboard.press("Shift+ArrowDown");
	await page.keyboard.press("Shift+ArrowDown");
	await settleFrames(page);
	expect((await texts(page)).length).toBe(3);
	await hoverOn(page, SECOND);
	await pressGrip(page);
	await expect(menu(page)).toBeVisible();
	await expect(menu(page).getByText("3 blocks", { exact: true })).toBeVisible();
	await row(menu(page), "Delete 3 blocks").click();
	const lines = [FIRST, SECOND, THIRD];
	const kept = context.before
		.split("\n\n")
		.filter((block) => !lines.some((line) => block.startsWith(line)))
		.join("\n\n");
	await diskIs(context, kept);
};

export const checkedOnOpen = async ({ page, caretAt }: ContractContext) => {
	await caretAt(SECOND);
	await pressKeys(page, "Mod-/");
	await expect(menu(page)).toBeVisible();
	await page.keyboard.press("ArrowDown");
	await settleFrames(page);
	expect(await focusedLabel(page)).toMatch(/^Turn into/);
	await page.keyboard.press("ArrowRight");
	const list = page.getByRole("menu", { name: "Turn into" });
	await expect(list).toBeVisible();
	await expect(
		list.getByRole("menuitemradio", { name: /Paragraph/ }),
	).toBeFocused();
	await expect(
		list.getByRole("menuitemradio", { name: /Paragraph/ }),
	).toHaveAttribute("aria-checked", "true");
};
