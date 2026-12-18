import { expect, type Locator, type Page } from "@playwright/test";
import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import {
	contentDirectory,
	realPostFixture,
	workerScoped,
	writeAtomic,
} from "./paths";
import {
	blockHandle,
	openEditor,
	releaseEditor,
	settleFrames,
	waitForRenders,
} from "./editor";
import { handleOwns } from "./handle-owner";
import { caretAtBlockEnd } from "./components";
import { copyChanged } from "./disk-copy";
import { resetPost } from "./content-sync";

export const realBaseSlug = "drafts/markdown";
export const realSlug = workerScoped(realBaseSlug);

const origin = realPostFixture;

export const realDirectory = contentDirectory(realSlug);
export const realFile = path.join(realDirectory, "index.mdx");

export const readRealPost = () => readFile(realFile, "utf8");

export const realSource = () =>
	readFile(path.join(origin, "index.mdx"), "utf8");

const copyRealMedia = async (slug: string) => {
	const directory = contentDirectory(slug);
	await mkdir(directory, { recursive: true });
	for (const entry of await readdir(origin, { withFileTypes: true }))
		if (entry.isFile() && entry.name !== "index.mdx")
			await copyChanged(
				path.join(origin, entry.name),
				path.join(directory, entry.name),
			);
};

export const copyRealPost = async (slug: string, source?: string) => {
	await copyRealMedia(slug);
	await writeAtomic(
		path.join(contentDirectory(slug), "index.mdx"),
		source ?? (await realSource()),
	);
};

export const writeRealPost = async (source?: string) => {
	await copyRealMedia(realSlug);
	return resetPost(realSlug, source ?? (await realSource()));
};

export const openRealPost = async (page: Page) => {
	await openEditor(page, realSlug);
	await waitForRenders(page);
};

export const resetRealPost = async (page: Page) => {
	await releaseEditor(page);
	await writeRealPost();
};

export const closeMenus = async (page: Page) => {
	const menus = page.locator('[role="menu"]');
	for (let attempt = 0; attempt < 3 && (await menus.count()); attempt += 1) {
		await page.keyboard.press("Escape");
		await settleFrames(page);
	}
	await expect(menus).toHaveCount(0);
};

export const TEXT_BLOCK = ":is(p, [data-postkit-tight])";

export const hoverBlockStart = async (page: Page, block: Locator) => {
	await block.scrollIntoViewIfNeeded();
	let nudge = 0;
	await expect(async () => {
		await settleFrames(page);
		await block.hover({ position: { x: 12 + nudge, y: 6 } });
		nudge = (nudge + 4) % 12;
		await expect(blockHandle(page)).toBeVisible({ timeout: 1_000 });
	}).toPass();
	await expect.poll(() => handleOwns(block)).toBe(true);
};

export const hoverText = (page: Page, text: string, css = TEXT_BLOCK) =>
	hoverBlockStart(
		page,
		page.locator(`.postkit-content ${css}`, { hasText: text }).first(),
	);

export const chooseBlockAction = async (page: Page, action: string) => {
	await page.getByRole("button", { name: "Block actions" }).click();
	await page.getByRole("menuitem", { name: action }).click();
	await settleFrames(page);
};

export const blockAction = async (page: Page, text: string, action: string) => {
	await hoverText(page, text);
	await chooseBlockAction(page, action);
};

export const items = (page: Page, first: string) =>
	page
		.locator(".postkit-content ol", { hasText: first })
		.last()
		.locator(":scope > li");

export const count = (text: string, needle: string) =>
	text.split(needle).length - 1;

export const caretAtParagraphEnd = (page: Page, text: string) =>
	caretAtBlockEnd(
		page.locator(`.postkit-content ${TEXT_BLOCK}`, { hasText: text }).first(),
	);
