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
import { variantSource, type AlbumKind } from "./source";

export const PREVIEW = "[data-postkit-item-preview]";
export const DROP_LINE = ".postkit-drop-line";
export const MARKER = ".postkit-carousel-marker";
export const MENU = "[role=menu][aria-label='Block actions']";

const TAG = { carousel: "Carousel", gallery: "Gallery" } as const;
const OTHER = { carousel: "gallery", gallery: "carousel" } as const;
const ITEMS = {
	carousel: 'figure[data-component="Image"]',
	gallery: ":scope > [data-postkit-slot] > [data-component]",
} as const;

export type Variant = {
	page: Page;
	kind: AlbumKind;
	source: string;
	readDisk: () => Promise<string>;
};

export const album = (page: Page, kind: AlbumKind) =>
	page.locator(`.postkit-content > [data-component="${TAG[kind]}"]`).first();

export const other = (page: Page, kind: AlbumKind) => album(page, OTHER[kind]);

export const itemsOf = (page: Page, kind: AlbumKind) =>
	album(page, kind).locator(ITEMS[kind]);

export const otherItems = (page: Page, kind: AlbumKind) =>
	other(page, kind).locator(ITEMS[OTHER[kind]]);

export const paragraph = (page: Page, text: string) =>
	page.locator(".postkit-content > p", { hasText: text });

export const openVariant = async (
	page: Page,
	kind: AlbumKind,
	readDisk: () => Promise<string>,
): Promise<Variant> => {
	const fixture = useFixture(kind);
	const source = variantSource(await fixture.source(), kind);
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save").catch(() => undefined);
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(readDisk).toBe(source);
	return { page, kind, source, readDisk };
};

const expected = (kind: AlbumKind, name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `${kind}.items-${name}.mdx`), "utf8");

export const expectBytes = async (variant: Variant, name: string) => {
	await waitForSaved(variant.page);
	await expect
		.poll(variant.readDisk, {
			message: `disk equals ${variant.kind}.items-${name}.mdx`,
		})
		.toBe(await expected(variant.kind, name));
};

export const expectSource = async (variant: Variant, message: string) => {
	await waitForSaved(variant.page);
	await expect.poll(variant.readDisk, { message }).toBe(variant.source);
};

export const undoRedo = async (variant: Variant, name: string) => {
	await expectBytes(variant, name);
	await variant.page.evaluate(() => window.__postkit!.view.focus());
	await press(variant.page, "history.undo");
	await expectSource(variant, "one ⌘Z restores every byte");
	await press(variant.page, "history.redo");
	await expectBytes(variant, name);
	await press(variant.page, "history.undo");
	await expectSource(variant, "⌘Z after ⇧⌘Z restores every byte again");
};

export const picked = (page: Page, kind: AlbumKind) =>
	album(page, kind).locator(".is-picked");

export const center = async (target: Locator) => {
	await target.scrollIntoViewIfNeeded();
	const box = (await target.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

export const gapBetween = async (page: Page, above: string, below: string) => {
	await paragraph(page, below).evaluate((node) =>
		node.scrollIntoView({ block: "center" }),
	);
	await settleFrames(page);
	const top = (await paragraph(page, above).boundingBox())!;
	const bottom = (await paragraph(page, below).boundingBox())!;
	return { x: top.x + 40, y: (top.y + top.height + bottom.y) / 2 };
};

export const dragFrom = async (
	page: Page,
	from: Locator,
	to: () => Promise<{ x: number; y: number }>,
	during: () => Promise<unknown>,
) => {
	const start = await center(from);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(start.x + 8, start.y + 6, { steps: 3 });
	const end = await to();
	await page.mouse.move(end.x, end.y, { steps: 12 });
	await page.mouse.move(end.x, end.y + 0.5);
	await settleFrames(page);
	await during();
	await page.mouse.up();
	await settleFrames(page);
	await expect(page.locator(PREVIEW)).toHaveCount(0);
	await expect(page.locator(MARKER)).toHaveCount(0);
};
