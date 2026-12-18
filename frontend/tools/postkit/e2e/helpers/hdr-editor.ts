import { expect, type Page } from "@playwright/test";
import {
	blockHandle,
	placeCaret,
	releaseEditor,
	waitForRenders,
	waitForSaved,
} from "./editor";
import {
	avifFiles,
	dropMedia,
	pasteMedia,
	removeFiles,
	type HdrMediaResult,
} from "./media";
import {
	chooseBlockAction,
	readRealPost,
	realDirectory,
	writeRealPost,
} from "./real-post";
import { renderedPost } from "./rendered";
import { pictureFacts, presentFiles, unmirrorFacts } from "./hdr";

export const resetRealPostMedia = async (page: Page, added: string[]) => {
	await releaseEditor(page);
	await writeRealPost();
	await removeFiles(realDirectory, added);
};

export const figures = (page: Page) =>
	page.locator('.postkit-content figure[data-component="Image"]');

export const inspectorBadge = async (page: Page, picture: string) => {
	const figure = figures(page).filter({
		has: page.locator(`source[srcset*="${picture}"], img[src*="${picture}"]`),
	});
	await figure.locator(".img-container").click();
	const dialog = page.getByRole("dialog", { name: "Image settings" });
	await expect(dialog).toBeVisible();
	const badge = dialog.locator("[data-postkit-hdr]");
	const text = (await badge.count()) ? await badge.textContent() : null;
	await page.keyboard.press("Escape");
	return text;
};

type UploadOutcome = { created: string[]; response: HdrMediaResult };

export const uploadAndWait = async (
	page: Page,
	file: string,
	mode: "drop" | "paste",
): Promise<UploadOutcome> => {
	const before = await avifFiles(realDirectory);
	const total = await figures(page).count();
	const target = page.locator(".postkit-content p").first();
	await target.scrollIntoViewIfNeeded();
	if (mode === "paste") await placeCaret(page, target);
	const response =
		mode === "drop"
			? await dropMedia(page, target, file)
			: await pasteMedia(page, file);
	await expect(figures(page)).toHaveCount(total + 1, { timeout: 30_000 });
	await waitForRenders(page);
	await waitForSaved(page);
	const after = await avifFiles(realDirectory);
	return {
		created: after.filter((name) => !before.includes(name)),
		response,
	};
};

const deleteBlockOf = async (page: Page, stem: string) => {
	const figure = figures(page).filter({
		has: page.locator(`[srcset*="${stem}"]`),
	});
	await figure.hover({ position: { x: 12, y: 12 } });
	await expect(blockHandle(page)).toBeVisible();
	await chooseBlockAction(page, "Delete");
	await waitForSaved(page);
};

export const undoRedoDelete = async (
	page: Page,
	created: string[],
	stem: string,
) => {
	await page.locator(".postkit-content").focus();
	await page.keyboard.press("ControlOrMeta+z");
	await waitForSaved(page);
	await expect.poll(readRealPost).not.toContain(stem);
	await expect.poll(() => presentFiles(created)).toEqual([]);
	await page.keyboard.press("ControlOrMeta+Shift+z");
	await waitForSaved(page);
	await expect.poll(readRealPost).toContain(`./${stem}"`);
	await expect.poll(() => presentFiles(created)).toEqual(created);
	await deleteBlockOf(page, stem.slice(0, 8));
	await expect.poll(readRealPost).not.toContain(stem);
	await expect.poll(() => presentFiles(created)).toEqual([]);
};

const servedFacts = async (page: Page, selector: string) => {
	const reader = await renderedPost(page, async (article) =>
		Boolean(await article.locator(selector).count()),
	);
	try {
		return await pictureFacts(reader.locator(selector).first());
	} finally {
		await reader.close();
		await page.bringToFront();
	}
};

export const expectServedSet = async (page: Page, stem: string) => {
	const name = stem.replace(".avif", "");
	const selector = `picture:has(source[srcset*="${name}-680w.avif"])`;
	const onPage = await servedFacts(page, selector);
	expect(onPage.sources[0].type).toBe("image/avif");
	expect(onPage.sources[0].srcset).toMatch(
		new RegExp(
			`${name}-680w\\.avif\\S* 680w, \\S*${name}-1360w\\.avif\\S* 1360w, \\S*${name}\\.avif\\S* 1600w$`,
		),
	);
	expect(Number(onPage.headroom)).toBeGreaterThan(0);
	expect(onPage.imgSrc).toContain("webp");
	const inEditor = await pictureFacts(
		page.locator(`.postkit-content ${selector}`).first(),
	);
	expect(inEditor).toEqual(unmirrorFacts(onPage));
};

const BADGE = /^HDR · (\d+\.\d) stops$/;

const servedHeadroom = async (page: Page, stem: string) =>
	Number(
		(
			await servedFacts(
				page,
				`picture:has(source[srcset*="${stem.replace(".avif", "")}"])`,
			)
		).headroom,
	);

export const expectAgreedHeadroom = async (
	page: Page,
	stem: string,
	headroom: number,
) => {
	const stops = Math.log2(headroom);
	const badge = await inspectorBadge(page, stem.slice(0, 8));
	const badgeStops = Number(BADGE.exec(badge ?? "")?.[1]);
	expect(Math.abs(badgeStops - stops), `${badge} vs ${stops}`).toBeLessThan(
		0.06,
	);
	const served = await servedHeadroom(page, stem);
	expect(Math.abs(served - stops), `page ${served} vs ${stops}`).toBeLessThan(
		0.006,
	);
	return { stops, badge, served };
};
