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
import {
	BEFORE,
	grid,
	PANEL,
	placed,
	selectGallery,
	sheet,
	title,
} from "../gallery/page";

export { PANEL };
export const OPENING = '<Gallery caption="Three pictures">';
export const THIRD = '\t<Image alt="Third picture" src={galleryThree} />\n';

export const layout = (page: Page) =>
	page.locator(PANEL).getByRole("group", { name: "Layout" });

export const segment = (page: Page, label: string) =>
	layout(page).getByRole("radio", { name: label, exact: true });

export const note = (page: Page) => page.locator("#postkit-field-layout-note");

export const openLayout = async (page: Page, count = 3) => {
	await page.locator(".postkit-content > p", { hasText: BEFORE }).click();
	await placed(page, count);
	await selectGallery(page);
	if ((page.viewportSize()?.width ?? 720) < 1000) {
		const peek = page.locator("[data-postkit-peek]");
		await expect(peek.or(sheet(page)).first()).toBeVisible();
		if (await peek.isVisible()) await page.keyboard.press("Enter");
		await expect(sheet(page)).toBeVisible();
	}
	await expect(title(page)).toHaveText(
		new RegExp(`^Gallery\\s*·\\s*${count} items?\\s*$`),
	);
	await expect(layout(page)).toBeVisible();
	await settleFrames(page);
};

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `gallery-layout.${name}.mdx`), "utf8");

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
		`disk equals gallery-layout.${name}`,
	);

export const undoTo = async (
	{ page, readDisk }: ContractContext,
	source: string,
	message: string,
) => {
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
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

export const albumShape = (root: Locator) =>
	root.evaluate((figure) => {
		const walk = (node: Element): string => {
			const kind = ["cell", "row", "column"].find((name) =>
				node.classList.contains(`gallery-${name}`),
			);
			const inner = [...node.children].map(walk).filter(Boolean).join(",");
			if (!kind) return inner;
			const style = node.getAttribute("style");
			return kind === "cell" ? `cell:${style}` : `${kind}:${style}(${inner})`;
		};
		const album = figure.querySelector(".gallery-album");
		return album ? walk(album) : "";
	});

export const editorShape = (page: Page) => albumShape(grid(page));

export const pageShape = async (page: Page) => {
	const context = await page
		.context()
		.browser()!
		.newContext({ serviceWorkers: "block" });
	const published = await context.newPage();
	const { origin } = new URL(page.url());
	await published.goto(`${origin}/${useFixture("gallery").slug}`);
	const shape = await albumShape(published.locator("figure.gallery").first());
	await context.close();
	return shape;
};
