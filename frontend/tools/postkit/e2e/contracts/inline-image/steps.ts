import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { collectErrors } from "../../helpers/contract-page";
import { syncSelection } from "../../helpers/editor";
import {
	BEFORE,
	closePanel,
	expectDisk,
	glyph,
	openGlyphSettings,
	openVariant,
	PANEL,
	selectedType,
	undoTo,
} from "./page";

const boxOf = (page: Page, selector: string) =>
	page
		.locator(selector)
		.first()
		.evaluate((node) => {
			const image = node.getBoundingClientRect();
			const line = node.closest("p")!.getBoundingClientRect();
			const style = getComputedStyle(node);
			const round = (value: number) => Math.round(value * 10) / 10;
			return {
				height: round(image.height),
				offset: round(image.top - line.top),
				display: style.display,
				align: style.verticalAlign,
			};
		});

const arrow = async (page: Page, key: "ArrowLeft" | "ArrowRight") => {
	await page.keyboard.press(key);
	await syncSelection(page);
	return selectedType(page);
};

const stand = async (context: ContractContext) => {
	await context.caretAt(BEFORE);
	expect(await arrow(context.page, "ArrowRight"), "→ selects it").toBe(
		"inlineImage",
	);
};

export const rendersAtTextSize = async (context: ContractContext) => {
	const { page } = context;
	const errors = collectErrors(page);
	await openVariant(context);
	const image = glyph(page).locator("img");
	await image.evaluate((node) => node.scrollIntoView({ block: "center" }));
	await expect
		.poll(() =>
			image.evaluate(
				(node: HTMLImageElement) => node.complete && node.naturalWidth > 0,
			),
		)
		.toBe(true);
	const drawn = await boxOf(page, ".postkit-inline-image img");
	expect(drawn).toMatchObject({
		height: 24,
		display: "inline-block",
		align: "middle",
	});
	const emoji = await boxOf(page, '[data-component="Emoji"] img');
	expect(drawn.offset, "it sits in its line like the Emoji").toBe(emoji.offset);
	await expect(page.locator(".postkit-content code[data-unknown]")).toHaveCount(
		0,
	);
	await expect(glyph(page)).toHaveAttribute("contenteditable", "false");
	expect(errors, "console errors and page errors").toEqual([]);
};

export const selectsAndOpens = async (context: ContractContext) => {
	const { page } = context;
	await openVariant(context);
	const dialog = await openGlyphSettings(page);
	await expect(glyph(page)).toHaveClass(/is-selected/);
	expect(await selectedType(page)).toBe("inlineImage");
	await expect(
		dialog.getByRole("group", { name: "Source" }).first(),
	).toBeVisible();
	await expect(dialog.getByRole("button", { name: "Replace" })).toBeVisible();
	await expect(dialog.getByRole("textbox", { name: "Alt text" })).toHaveValue(
		"",
	);
	await closePanel(page);
	await stand(context);
	expect(await arrow(page, "ArrowRight"), "→ again leaves it").toBe("text");
	expect(await arrow(page, "ArrowLeft"), "← selects it back").toBe(
		"inlineImage",
	);
	await page.keyboard.press("Enter");
	await expect(page.locator(PANEL), "↵ opens its settings").toBeVisible();
};

export const altEdited = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context);
	const dialog = await openGlyphSettings(page);
	const field = dialog.locator("#postkit-field-alt");
	await field.click();
	await page.keyboard.type("a grinning face");
	await page.keyboard.press("Tab");
	await expectDisk(page, readDisk, "alt");
	await closePanel(page);
	await undoTo(context, source, "⌘Z restores the empty alt");
};

export const backspaceDeletes = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context);
	await stand(context);
	expect(await arrow(page, "ArrowRight")).toBe("text");
	await page.keyboard.press("Backspace");
	await expectDisk(page, readDisk, "deleted");
	await undoTo(context, source, "⌘Z restores the picture exactly");
	await stand(context);
	await page.keyboard.press("Backspace");
	await expectDisk(page, readDisk, "deleted");
	await undoTo(context, source, "⌘Z restores it again");
};

export const typesAfter = async (context: ContractContext) => {
	const { page, readDisk } = context;
	const source = await openVariant(context);
	await stand(context);
	await page.keyboard.type("!");
	await expectDisk(page, readDisk, "typed");
	await undoTo(context, source, "⌘Z removes the typed text");
};
