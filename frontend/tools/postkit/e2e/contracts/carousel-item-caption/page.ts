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

export const MENU = "[role=menu][aria-label='Block actions']";
export const PANEL = "[data-postkit-inspector]";
export const ADD = "Add caption";
export const FIRST = '<Image alt="First slide" src={carouselOne} />';
export const SECOND = '<Image alt="Second slide" src={carouselTwo} />';
export const ALONE = '<Image alt="Alone" src={carouselOne} />';
export const BEFORE = "Paragraph before the carousel.";
export const AFTER = "Paragraph after the carousel.";

const STRIP = '.postkit-content > [data-component="Carousel"]';
const GRID = '.postkit-content > [data-component="Gallery"]';
const LOOSE = '.postkit-content > [data-component="Image"]';

const VARIANT = [
	"",
	"<Gallery>",
	'\t<Image alt="Cell one" src={carouselOne} />',
	'\t<Image alt="Cell two" src={carouselTwo} />',
	"</Gallery>",
	"",
	ALONE,
	"",
	"Paragraph after the pictures.",
	"",
].join("\n");

export const picture = (page: Page, index: number) =>
	page.locator(STRIP).first().locator(":scope > figure").nth(index);

export const cell = (page: Page, index: number) =>
	page
		.locator(GRID)
		.first()
		.locator(":scope > [data-postkit-slot] > [data-component]")
		.nth(index);

export const loose = (page: Page) => page.locator(LOOSE).first();

export const menu = (page: Page) => page.locator(MENU);

export const row = (page: Page) =>
	menu(page).getByRole("menuitem", { name: ADD, exact: true });

export const panelButton = (page: Page) =>
	page.locator(PANEL).getByRole("button", { name: ADD, exact: true });

export const paragraph = (page: Page, text: string) =>
	page.locator(".postkit-content > p", { hasText: text });

const AT = { x: 40, y: 40 };

export const select = async (page: Page, target: Locator, hit = target) => {
	await target.scrollIntoViewIfNeeded();
	await hit.click({ position: AT });
	await expect(target).toHaveClass(/is-selected/);
	await settleFrames(page);
};

export const rightClick = async (page: Page, target: Locator, hit = target) => {
	await select(page, target, hit);
	await hit.click({ button: "right", position: AT });
	await expect(menu(page)).toBeVisible();
	await settleFrames(page);
};

export const image = (page: Page, index: number) =>
	picture(page, index).locator("img").first();

export const openOnPicture = (page: Page) =>
	rightClick(page, picture(page, 0), image(page, 0));

export const caretPlace = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const { $from } = selection;
		return {
			empty: selection.empty,
			line: $from.parent.type.name,
			text: $from.parent.textContent,
			owner: $from.depth > 1 ? $from.node(-1).type.name : null,
			album: $from.depth > 2 ? $from.node(-2).type.name : null,
			index: $from.depth > 2 ? $from.index(-2) : null,
		};
	});

export const expectCaretInCaption = async (page: Page, index = 0) => {
	await expect
		.poll(() => caretPlace(page), {
			message: "the caret sits on the picture's caption line",
		})
		.toMatchObject({
			empty: true,
			line: "paragraph",
			owner: "image",
			album: "carousel",
			index,
		});
};

export const expectedFile = (name: string) =>
	readFile(
		path.join(CONTRACTS_EXPECTED, `carousel-item-caption.${name}.mdx`),
		"utf8",
	);

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: `disk equals carousel-item-caption.${name}` })
		.toBe(await expectedFile(name));
};

export const expectSource = async (
	page: Page,
	readDisk: () => Promise<string>,
	source: string,
	message: string,
) => {
	await waitForSaved(page);
	await expect.poll(readDisk, { message }).toBe(source);
};

export const openVariant = async (page: Page, before: string) => {
	const fixture = useFixture("carousel");
	const source = `${before}${VARIANT}`;
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save");
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
	return source;
};
