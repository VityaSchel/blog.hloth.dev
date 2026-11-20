import { expect, type Locator, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import type { UploadResponse } from "blog.hloth.dev-editor/src/media/protocol";
import { frontendRoot, realPostFixture, workerDirectory } from "./paths";
import { dropTransfer, pasteMedia } from "./media";
import { placeCaret } from "./editor";
import { openPalette, second } from "./surfaces";
import { armChooser } from "./file-chooser";

const execFileAsync = promisify(execFile);
let samples: Promise<string[]> | undefined;

export const sampleDirectory = workerDirectory("upload-samples");

export const samplePath = (fileName: string) =>
	path.join(sampleDirectory, fileName);

export const buildSamples = () =>
	(samples ??= execFileAsync(
		"bun",
		[
			path.join(frontendRoot, "tools/postkit/media/fixtures/upload-samples.ts"),
			sampleDirectory,
			path.join(realPostFixture, "banner.avif"),
			path.join(realPostFixture, "a47d9fb733594a52-680w.avif"),
		],
		{ cwd: frontendRoot, maxBuffer: 4 * 1024 * 1024 },
	).then(({ stdout }) => JSON.parse(stdout.trim().split("\n").at(-1)!)));

export const UPLOAD_TIMEOUT = 120_000;

export const mediaResponse = (page: Page) =>
	page
		.waitForResponse(
			(response) =>
				response.request().method() === "POST" &&
				new URL(response.url()).pathname === "/_editor/media",
			{ timeout: UPLOAD_TIMEOUT },
		)
		.then(async (response) => (await response.json()) as UploadResponse);

export const uploadCards = (page: Page) =>
	page.locator(".postkit-content [data-upload-slot] [data-upload-phase]");

export const uploadCard = (page: Page, name: string) =>
	page.getByRole("region", { name: `Upload ${name}` });

export const figures = (page: Page) =>
	page.locator('.postkit-content figure[data-component="Image"]');

export type EntryPoint = "drop" | "paste" | "palette" | "asset field";

export const ENTRY_POINTS: EntryPoint[] = [
	"drop",
	"paste",
	"palette",
	"asset field",
];

const choose = async (
	page: Page,
	open: () => Promise<void>,
	files: string[],
) => {
	const { picked: chooser } = await armChooser(page);
	await open();
	await (await chooser).setFiles(files);
};

export const imageSettings = (page: Page) =>
	page.getByRole("dialog", { name: "Image settings" });

export const openImageSettings = async (page: Page, figure: Locator) => {
	await figure.locator(".img-container").click();
	await expect(imageSettings(page)).toBeVisible();
};

export const uploadVia = async (
	page: Page,
	entry: EntryPoint,
	file: string,
) => {
	if (entry === "drop") return dropTransfer(page, second(page), file);
	if (entry === "paste") {
		await placeCaret(page, second(page));
		return void pasteMedia(page, file).catch(() => undefined);
	}
	if (entry === "palette") {
		const palette = await openPalette(page);
		return choose(
			page,
			() =>
				palette
					.getByRole("option", { name: /^Image/ })
					.first()
					.click(),
			[file],
		);
	}
	await openImageSettings(page, figures(page).first());
	await choose(
		page,
		() =>
			imageSettings(page)
				.getByRole("button", { name: /Replace|Upload|Choose file/ })
				.click(),
		[file],
	);
};

export const toastText = (page: Page) =>
	page.locator("[data-sonner-toaster] [data-sonner-toast]:visible").first();

export type ToastBox = {
	left: number;
	right: number;
	top: number;
	bottom: number;
	width: number;
	height: number;
	reasonShown: boolean;
	nameTruncated: boolean;
};

export const toastBox = (toast: Locator): Promise<ToastBox> =>
	toast.evaluate((element) => {
		const rect = element.getBoundingClientRect();
		const text = element.querySelector<HTMLElement>("[data-description]");
		const name = element.querySelector<HTMLElement>("[data-title]");
		return {
			left: rect.left,
			right: rect.right,
			top: rect.top,
			bottom: rect.bottom,
			width: rect.width,
			height: rect.height,
			reasonShown:
				!!text &&
				text.getBoundingClientRect().height > 0 &&
				text.scrollWidth <= text.clientWidth + 1 &&
				text.scrollHeight <= text.clientHeight + 1,
			nameTruncated:
				!!name &&
				(name.textContent?.includes("…") ||
					name.scrollWidth > name.clientWidth),
		};
	});

export const overlaps = (
	a: { left: number; right: number; top: number; bottom: number },
	b: { x: number; y: number; width: number; height: number },
) =>
	a.left < b.x + b.width &&
	a.right > b.x &&
	a.top < b.y + b.height &&
	a.bottom > b.y;

const TYPES: Record<string, string> = {
	".jpg": "image/jpeg",
	".heic": "image/heic",
	".gif": "image/gif",
	".png": "image/png",
	".webp": "image/webp",
	".avif": "image/avif",
};

export const dropFiles = async (
	page: Page,
	target: Locator,
	files: string[],
) => {
	const payload = await Promise.all(
		files.map(async (file) => ({
			name: path.basename(file),
			type: TYPES[path.extname(file)] ?? "application/octet-stream",
			data: (await readFile(file)).toString("base64"),
		})),
	);
	const transfer = await page.evaluateHandle((entries) => {
		const data = new DataTransfer();
		for (const { name, type, data: b64 } of entries)
			data.items.add(
				new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, {
					type,
				}),
			);
		return data;
	}, payload);
	const box = (await target.boundingBox())!;
	await target.dispatchEvent("drop", {
		dataTransfer: transfer,
		clientX: box.x + box.width / 2,
		clientY: box.y + box.height / 2,
	});
};
