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
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { press } from "../keys";
import type { ContractContext } from "../run";
import { BEFORE, grid, items, PANEL, placed } from "../gallery/page";

export { PANEL };
export const FIELD = "#postkit-field-item-caption";
export const ITEM_VIEW = `${PANEL} [data-carousel-item-view]`;
export const SECOND = '<Image alt="Second picture" src={galleryTwo} />';
export const THIRD = '<Image alt="Third picture" src={galleryThree} />';
export const LINK = "Seen at [the market](https://example.org)";
export const MENU = "[role=menu][aria-label='Block actions']";

export const field = (page: Page) => page.locator(PANEL).locator(FIELD);

export const overlay = (page: Page, index: number) =>
	grid(page).locator(`[data-postkit-item="${index}"] figcaption`);

export const selectPicture = async (page: Page, index: number) => {
	await page.locator(".postkit-content > p", { hasText: BEFORE }).click();
	await placed(page);
	const item = items(page).nth(index);
	await item.click({ position: { x: 40, y: 40 } });
	await expect(item).toHaveClass(/is-selected/);
	await settleFrames(page);
};

export const openPicture = async (page: Page, index = 1) => {
	await selectPicture(page, index);
	const peek = page.locator("[data-postkit-peek]");
	await expect(peek.or(field(page)).first()).toBeVisible();
	if (await peek.isVisible()) await page.keyboard.press("Enter");
	await expect(field(page)).toBeVisible();
	await settleFrames(page);
};

export const typeCaption = async (page: Page, text: string) => {
	await field(page).click();
	await page.keyboard.type(text);
};

export const commitCaption = async (page: Page) => {
	await page.keyboard.press("ControlOrMeta+Enter");
	await expect(field(page), "⌘↵ moves on").not.toBeFocused();
	await settleFrames(page);
};

export const addLink = async (page: Page, surface: Locator) => {
	await expect(surface.locator(FIELD)).toBeVisible();
	await typeCaption(page, LINK);
	await commitCaption(page);
};

export const expectedFile = (name: string) =>
	readFile(
		path.join(CONTRACTS_EXPECTED, `gallery-item-caption.${name}.mdx`),
		"utf8",
	);

export const expectSource = async (
	page: Page,
	readDisk: () => Promise<string>,
	source: string,
	message: string,
) => {
	await waitForSaved(page);
	await expect.poll(readDisk, { message }).toBe(source);
};

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) =>
	expectSource(
		page,
		readDisk,
		await expectedFile(name),
		`disk equals gallery-item-caption.${name}`,
	);

export const undoTo = async (
	{ page, readDisk }: ContractContext,
	source: string,
	message: string,
	id = "history.undo",
) => {
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, id);
	await expectSource(page, readDisk, source, message);
};

export const openVariant = async (
	{ page, before }: ContractContext,
	edit: (source: string) => string,
) => {
	const source = edit(before);
	if (source === before) throw new Error("the gallery fixture changed");
	const fixture = useFixture("gallery");
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save").catch(() => undefined);
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
	return source;
};

export const caretOutOfGrid = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const { type } = selection.toJSON() as { type: string };
		return {
			type,
			depth: selection.$from.depth,
			parent: selection.$from.parent.type.name,
		};
	});

export const historySteps = (page: Page) =>
	page.evaluate(() => {
		const { state } = window.__postkit!.view;
		const plugin = state.plugins.find((entry) =>
			(entry as unknown as { key: string }).key.startsWith("history$"),
		)!;
		const history = plugin.getState(state) as { done: { eventCount: number } };
		return history.done.eventCount;
	});

const PAST_GROUP_DELAY = 600;

export const pauseUntilDrawn = async (page: Page, text: string | null) => {
	await page.clock.fastForward(PAST_GROUP_DELAY);
	const caption = overlay(page, 1);
	if (text === null) await expect(caption).toHaveCount(0);
	else await expect(caption).toHaveText(text);
	await waitForSaved(page);
};
