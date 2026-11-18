import { expect, type Page } from "@playwright/test";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { galleryDirectory } from "./paths";
import { shootThemes } from "./styles";
import { settleFrames } from "./editor";
import { conflictDialog, slowStatus } from "./real-openers";
import { closeSurface, surfaceNamed } from "./real-surfaces";

const GALLERY_SURFACES = [
	"palette",
	"block-menu",
	"submenu",
	"toolbar",
	"text-style",
	"inline-style",
	"link",
	"inspector",
	"emoji",
	"banner",
	"source",
	"conflict-dialog",
	"status",
	"handle",
];

const SOURCES: Record<string, string> = { emoji: "inspector-emoji" };

export const GALLERY_NARROW = 720;

export const gallerySet = (width?: number) => (width ? `-${width}` : "");

export const galleryFile = (name: string, theme: string) =>
	path.join(galleryDirectory, `${name}-${theme}@2x.png`);

export const freshShot = (name: string, theme: string, since: number) =>
	stat(galleryFile(name, theme)).then(
		(found) => found.mtimeMs >= since,
		() => false,
	);

const shootStatus = async (page: Page, set: string) => {
	const status = await slowStatus(page);
	await shootThemes(page, status, `status${set}`);
	await page.unroute("**/_editor/save");
};

export const shootGallery = async (page: Page, set = "") => {
	for (const name of GALLERY_SURFACES) {
		if (name === "status" || name === "conflict-dialog") continue;
		const surface = surfaceNamed(SOURCES[name] ?? name);
		const opened = await surface.open(page);
		await opened.scrollIntoViewIfNeeded();
		await settleFrames(page);
		await settleFrames(page);
		await shootThemes(page, opened, `${name}${set}`);
		await closeSurface(page, surface, opened);
	}
	await shootStatus(page, set);
	const dialog = await conflictDialog(page);
	await shootThemes(page, dialog, `conflict-dialog${set}`);
	await page.unroute("**/_editor/save");
	await dialog.getByRole("button", { name: "Load from disk" }).click();
	await expect(dialog).toHaveCount(0);
};

export const galleryReport = async (since: number, set = "") =>
	Promise.all(
		GALLERY_SURFACES.map(async (surface) => {
			const name = `${surface}${set}`;
			const [light, dark] = await Promise.all(
				["light", "dark"].map((theme) => freshShot(name, theme, since)),
			);
			const [lightBytes, darkBytes] = await Promise.all(
				["light", "dark"].map((theme) =>
					readFile(galleryFile(name, theme)).catch(() => Buffer.alloc(0)),
				),
			);
			return { name, light, dark, themed: !lightBytes.equals(darkBytes) };
		}),
	);

export const expectedGallery = (set = "") =>
	GALLERY_SURFACES.map((surface) => ({
		name: `${surface}${set}`,
		light: true,
		dark: true,
		themed: true,
	}));
