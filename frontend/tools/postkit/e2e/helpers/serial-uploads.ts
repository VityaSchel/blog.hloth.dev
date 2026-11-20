import { expect, type Locator, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { UploadResponse } from "blog.hloth.dev-editor/src/media/protocol";
import { baseRoot, frontendRoot, realPostFixture } from "./paths";
import { caretAtParagraphEnd, realDirectory } from "./real-post";
import { uploadCard } from "./upload";
import { sha256 } from "./hdr";
import { armChooser } from "./file-chooser";

const run = promisify(execFile);

export const inputsRoot = path.join(baseRoot, "serial-inputs");
export const SAMPLE_FOLDER = path.join(
	process.env.HOME ?? "",
	"Downloads/release_hdrs_someday",
);
export const HDR_SAMPLES = ["IMG_1265.jpg"];
export const AUTHOR_AVIF = "already-converted-photo.avif";
export const AUTHOR_HEIC = "IMG_4512.heic";
export const TEXT_HEIC = "notes.heic";
export const AUTHOR_AVIF_SHA = "faa94daeaff0d5b4";
export const SERIAL_UPLOAD_TIMEOUT = 360_000;

const AVIF_SOURCES = [
	path.join(frontendRoot, "src/content/drafts/markdown/f0a77f269fae089b.avif"),
	path.join(realPostFixture, "f0a77f269fae089b.avif"),
];

export const inputPath = (name: string) => path.join(inputsRoot, name);

export const buildInputs = async () => {
	await mkdir(inputsRoot, { recursive: true });
	const source = AVIF_SOURCES.find((file) => existsSync(file))!;
	await copyFile(source, inputPath(AUTHOR_AVIF));
	const png = inputPath("IMG_4512.png");
	await run("sips", [
		"-s",
		"format",
		"png",
		inputPath(AUTHOR_AVIF),
		"--out",
		png,
	]);
	await run("sips", [
		"-s",
		"format",
		"heic",
		png,
		"--out",
		inputPath(AUTHOR_HEIC),
	]);
	await writeFile(
		inputPath(TEXT_HEIC),
		"A plain text note, renamed to .heic.\nIt holds no photo.\n",
	);
	for (const sample of HDR_SAMPLES)
		if (existsSync(path.join(SAMPLE_FOLDER, sample)))
			await copyFile(path.join(SAMPLE_FOLDER, sample), inputPath(sample));
};

export const digest = async (file: string) =>
	sha256(await readFile(file)).slice(0, 16);

const mediaResponse = (page: Page) =>
	page
		.waitForResponse(
			(response) =>
				response.request().method() === "POST" &&
				new URL(response.url()).pathname === "/_editor/media",
			{ timeout: SERIAL_UPLOAD_TIMEOUT },
		)
		.then(async (response) => (await response.json()) as UploadResponse);

export const pickThroughPalette = async (
	page: Page,
	files: string[],
	anchor = "Xerum, quo qui aut",
) => {
	await caretAtParagraphEnd(page, anchor);
	await page.keyboard.type("/ima");
	const palette = page.getByRole("dialog", { name: "Insert" });
	await expect(palette).toBeVisible();
	const { picked: chooser } = await armChooser(page);
	const response = mediaResponse(page);
	await palette
		.getByRole("option", { name: /^Image/ })
		.first()
		.click();
	const picked = await chooser;
	const accept = await picked.element().getAttribute("accept");
	await picked.setFiles(files);
	return { accept: new Set((accept ?? "").split(",")), response };
};

export const expectAdded = async (
	page: Page,
	name: string,
	response: Promise<UploadResponse>,
) => {
	const result = await response;
	expect(result, JSON.stringify(result)).toMatchObject({ status: "ok" });
	await expect(uploadCard(page, name)).toHaveCount(0, { timeout: 60_000 });
	await expect(page.locator("[data-upload-phase=failed]")).toHaveCount(0);
	await expect(
		page.locator("[data-sonner-toast][data-type=error]"),
	).toHaveCount(0);
	if (result.status !== "ok") throw new Error(result.message);
	return result;
};

export const outputPath = (file: string) => path.join(realDirectory, file);

export const figureOf = (page: Page, file: string) =>
	page
		.locator('.postkit-content figure[data-component="Image"]')
		.filter({ has: page.locator(`[srcset*="${file}"], [src*="${file}"]`) })
		.first();

export const imageSettings = (page: Page) =>
	page.getByRole("dialog", { name: "Image settings" });

export const routeNote = async (page: Page, figure: Locator) => {
	await figure.scrollIntoViewIfNeeded();
	await figure.locator(".img-container").click();
	const dialog = imageSettings(page);
	await expect(async () => {
		if (!(await dialog.isVisible())) await page.keyboard.press("Enter");
		await expect(dialog).toBeVisible({ timeout: 2_000 });
	}).toPass({ timeout: 15_000 });
	const note = dialog.locator("[data-asset-note]");
	await expect(note).toBeVisible();
	const text = (await note.textContent())?.trim() ?? "";
	await page.keyboard.press("Escape");
	return text;
};

export type CardText = {
	title: string;
	cause: string;
	card: string;
	outside: string[];
	overflowing: string[];
};

export const cardText = (card: Locator): Promise<CardText> =>
	card.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const outside: string[] = [];
		const overflowing: string[] = [];
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (!node.textContent?.trim()) continue;
			const range = document.createRange();
			range.selectNodeContents(node);
			for (const rect of Array.from(range.getClientRects()))
				if (
					rect.left < box.left - 0.5 ||
					rect.right > box.right + 0.5 ||
					rect.top < box.top - 0.5 ||
					rect.bottom > box.bottom + 0.5
				)
					outside.push(node.textContent.trim());
			const parent = node.parentElement!;
			if (parent.scrollWidth > parent.clientWidth + 1)
				overflowing.push(node.textContent.trim());
		}
		const read = (selector: string) =>
			element.querySelector<HTMLElement>(selector)?.innerText.trim() ?? "";
		return {
			title: read("[data-upload-title]"),
			cause: read("[data-upload-status]"),
			card: (element as HTMLElement).innerText.replace(/\s+/g, " ").trim(),
			outside,
			overflowing,
		};
	});
