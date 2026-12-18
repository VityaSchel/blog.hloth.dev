import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import {
	releaseEditor,
	settleFrames,
	waitForRenders,
	waitForSaved,
} from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { openSettings } from "../../helpers/inspector";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { press } from "../keys";
import type { ContractContext } from "../run";
import { variantOf } from "./variant";

export const PANEL = "[data-postkit-inspector]";
export const CAPTION = "Show alt as caption";

export type Which = "plain" | "inline" | "layout";
const ORDER: Record<Which, number> = { plain: 2, inline: 3, layout: 4 };

export const picture = (page: Page, which: Which) =>
	page.locator('.postkit-content > [data-component="Image"]').nth(ORDER[which]);

export const caption = (figure: Locator) =>
	figure.locator("p.whitespace-pre-wrap");

export const openVariant = async ({ page, before }: ContractContext) => {
	const fixture = useFixture("markdown");
	const source = variantOf(before);
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save");
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
	return source;
};

export const reveal = async (page: Page, which: Which) => {
	const figure = picture(page, which);
	await figure.evaluate((node) => node.scrollIntoView({ block: "center" }));
	await settleFrames(page);
	await waitForRenders(page);
	return figure;
};

export const openPictureSettings = async (page: Page, which: Which) => {
	const figure = await reveal(page, which);
	const dialog = await openSettings(page, figure, "Image settings", {
		position: { x: 60, y: 40 },
	});
	await settleFrames(page);
	return dialog;
};

export const altField = (dialog: Locator) =>
	dialog.locator("#postkit-field-alt");

export const closePanel = async (page: Page) => {
	await page.keyboard.press("Escape");
	await expect(page.locator(PANEL)).toBeHidden();
};

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `alt-lines.${name}.mdx`), "utf8");

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: `disk equals alt-lines.${name}` })
		.toBe(await expectedFile(name));
};

export const undoTo = async (
	{ page, readDisk }: ContractContext,
	source: string,
	message: string,
) => {
	await press(page, "history.undo");
	await waitForSaved(page);
	await expect.poll(readDisk, { message }).toBe(source);
};

export type CaptionState = { text: string; lines: number; wrap: string };

export const captionState = (figure: Locator) =>
	caption(figure).evaluate((node: HTMLElement): CaptionState => {
		const style = getComputedStyle(node);
		const height = node.getBoundingClientRect().height;
		const line = style.lineHeight.endsWith("px")
			? parseFloat(style.lineHeight)
			: parseFloat(style.lineHeight) * parseFloat(style.fontSize);
		return {
			text: node.innerText,
			lines: Math.round(height / line),
			wrap: style.whiteSpace,
		};
	});

export const expectCaption = async (
	figure: Locator,
	text: string,
	lines: number,
) => {
	await expect
		.poll(() => captionState(figure), {
			message: "the caption shows the lines as the page does",
		})
		.toEqual({ text, lines, wrap: "pre-wrap" });
};
