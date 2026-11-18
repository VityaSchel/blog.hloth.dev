import { expect, type Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { currentItem, editorFocused, focusInside } from "./contract-page";
import type { ContractContext } from "./contract-types";

const ITEMS =
	"[role^='menuitem']:not([aria-disabled='true']):not([data-disabled]), [role='option']:not([aria-disabled='true']), [role='tab']";

const step = async (page: Page, key: string) => {
	await page.keyboard.press(key);
	await settleFrames(page);
};

const expectRoving = async ({ page, surface }: ContractContext) => {
	const root = surface();
	const items = root.locator(ITEMS);
	const count = await items.count();
	expect(count, "a roving surface has items").toBeGreaterThan(1);
	const start = await currentItem(root);
	await step(page, "ArrowDown");
	const next = await currentItem(root);
	expect(next, "ArrowDown moves to another item").not.toBe(start);
	expect(next, "the moved-to item is in the surface").not.toBeNull();
	await step(page, "ArrowUp");
	expect(await currentItem(root), "ArrowUp moves back").toBe(start);
	const label = (index: number) =>
		items
			.nth(index)
			.evaluate(
				(element) =>
					`${element.getAttribute("role") ?? element.tagName}:${(element.getAttribute("aria-label") ?? element.textContent ?? "").trim()}`,
			);
	await step(page, "End");
	expect(await currentItem(root), "End moves to the last item").toBe(
		await label(count - 1),
	);
	await step(page, "Home");
	expect(await currentItem(root), "Home moves to the first item").toBe(
		await label(0),
	);
};

const expectTrap = async ({ page, surface }: ContractContext) => {
	const root = surface();
	const stops = await root
		.locator("button, input, textarea, select, [tabindex]:not([tabindex='-1'])")
		.count();
	for (const key of ["Tab", "Shift+Tab"])
		for (let index = 0; index <= stops; index += 1) {
			await step(page, key);
			expect(
				await focusInside(root),
				`${key} ${index + 1} keeps focus in the surface`,
			).toBe(true);
		}
};

const expectPassThrough = async ({ page, surface }: ContractContext) => {
	const root = surface();
	expect(await editorFocused(page), "the caret stays in the editor").toBe(true);
	const start = await currentItem(root);
	await step(page, "ArrowDown");
	const next = await currentItem(root);
	expect(next, "ArrowDown moves the highlight").not.toBe(start);
	await step(page, "ArrowUp");
	expect(await currentItem(root), "ArrowUp moves it back").toBe(start);
	expect(await editorFocused(page), "the caret is still in the editor").toBe(
		true,
	);
};

const MODELS = {
	roving: expectRoving,
	trap: expectTrap,
	"pass-through": expectPassThrough,
};

export const expectMovement = async (context: ContractContext) => {
	const { spec } = context;
	await context.open(spec.open.keyboard ? "keyboard" : "mouse");
	await MODELS[spec.movement!](context);
};
