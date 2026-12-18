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
import { openSettings } from "../../helpers/inspector";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { press } from "../keys";
import type { ContractContext } from "../run";
import { IMAGE_RANGE } from "../image-blur/page";

export { IMAGE_RANGE };
export const PANEL = "[data-postkit-inspector]";
export const SIDE_IMAGE =
	'.postkit-content > [data-component="Image"][data-side]';

export const sideImage = (page: Page) => page.locator(SIDE_IMAGE).first();

export const panel = (page: Page) => page.locator(PANEL);

export const position = (page: Page) =>
	panel(page).getByRole("group", { name: "Position" });

export const choice = (page: Page, label: string) =>
	position(page).getByRole("radio", { name: label, exact: true });

export const rotation = (page: Page) =>
	panel(page).getByRole("spinbutton", { name: "Rotation" });

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `image-side.${name}.mdx`), "utf8");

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
		`disk equals image-side.${name}`,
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
	image: string,
) => {
	if (!before.includes(IMAGE_RANGE))
		throw new Error("the real post lost its standalone image");
	const fixture = useFixture("markdown");
	const source = before.replace(IMAGE_RANGE, image);
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save");
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
	return source;
};

export const revealSide = async (page: Page) => {
	const index = await page.evaluate(() => {
		let count = 0;
		let found = -1;
		window.__postkit!.view.state.doc.forEach((node) => {
			if (node.type.name !== "image" || found >= 0) return;
			if (JSON.stringify(node.attrs.attributes).includes('"side"'))
				found = count;
			count += 1;
		});
		return found;
	});
	const figure = page
		.locator('.postkit-content > [data-component="Image"]')
		.nth(index);
	await figure.evaluate((node) => node.scrollIntoView({ block: "center" }));
	await settleFrames(page);
	await waitForRenders(page);
	await expect(figure).toHaveAttribute("data-side", /^(left|right)$/);
	return figure;
};

export const openSideSettings = async (page: Page) => {
	const figure = await revealSide(page);
	const dialog = await openSettings(page, figure, "Image settings", {
		position: { x: 80, y: 90 },
	});
	await settleFrames(page);
	return dialog;
};

export type SideFacts = {
	side: string | null;
	float: string;
	rotate: string;
	width: number;
	caption: number | null;
};

export const sideFacts = (figure: Locator): Promise<SideFacts> =>
	figure.evaluate((root) => {
		const media = root.querySelector(":scope > div");
		const caption = root.querySelector(":scope > figcaption");
		return {
			side: root.getAttribute("data-side"),
			float: getComputedStyle(root).float,
			rotate: media ? getComputedStyle(media).rotate : "",
			width: Math.round(root.getBoundingClientRect().width),
			caption: caption
				? Math.round(caption.getBoundingClientRect().width)
				: null,
		};
	});

export const closePanel = async (page: Page) => {
	await page.keyboard.press("Escape");
	await expect(panel(page)).toBeHidden();
};
