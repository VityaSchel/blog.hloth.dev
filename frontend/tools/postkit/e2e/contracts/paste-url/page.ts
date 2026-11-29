import { expect, type Page } from "@playwright/test";
import { settleFrames, syncSelection } from "../../helpers/editor";
import { expectBytes } from "../../helpers/contract-page";
import type { ContractContext } from "../../helpers/contract-types";
import { PASTE_STEP, pasteText } from "../keys";

export const MENU = "[data-postkit-paste-menu]";
export const LAST = "Last paragraph after the components.";
export const FIRST = "First paragraph with a few plain words.";
export const SECOND = "Second paragraph with";
export const HEADING = "First heading";
export const YOUTUBE = "https://www.youtube.com/watch?v=SaXj8yW1Sps";
export const EXAMPLE = "https://example.org";
export const SPOTIFY = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
export const HINT = "[data-postkit-preview-hint]";

export const pasteStep = (url: string) => `${PASTE_STEP}${url}`;

export const menu = (page: Page) => page.locator(MENU);

export const choices = (page: Page) =>
	menu(page)
		.getByRole("option")
		.evaluateAll((rows) => rows.map((row) => row.getAttribute("aria-label")));

export const block = (page: Page, name: string) =>
	page.locator(`.postkit-content [data-component=${name}]`);

export const keys = async (page: Page, ...pressed: string[]) => {
	for (const key of pressed) await page.keyboard.press(key);
	await settleFrames(page);
};

export const pasteAt = async (page: Page, url: string) => {
	await pasteText(page, url);
	await settleFrames(page);
	await settleFrames(page);
};

export const pasteOnNewLine = async (
	{ page, caretAt }: ContractContext,
	url: string,
) => {
	await caretAt(LAST);
	await page.keyboard.press("Enter");
	await syncSelection(page);
	await pasteAt(page, url);
};

export const expectMenu = async (page: Page, labels: string[]) => {
	await expect(menu(page)).toBeVisible();
	expect(await choices(page)).toEqual(labels);
};

export const expectFile = (
	context: ContractContext,
	bytes: string,
	range: string[] = [LAST],
) => expectBytes(context, { name: bytes, bytes, range });
