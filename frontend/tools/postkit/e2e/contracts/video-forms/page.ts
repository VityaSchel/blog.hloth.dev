import { copyFile, readFile } from "node:fs/promises";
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
import { parityMedia } from "../../helpers/parity-driver";
import { hoverBlockStart } from "../../helpers/real-post";
import type { ContractContext } from "../run";

export const PANEL = "[data-postkit-inspector]";
export const BLOCK_MENU = "[role=menu][aria-label='Block actions']";
export const BETWEEN = "Paragraph between the videos.";
export const VIDEO_ROWS = ["Regular video", "Carousel", "Gallery"];
export const IMAGE_ROWS = [
	"Regular image",
	"Full-bleed (Panorama)",
	"Carousel",
	"Gallery",
];

const ANCHOR = '<Image src={imga47d9fb73} alt="" />\n';
const CLIP = "video-forms-clip.webm";
const HVC1 = "video-forms-clip-hvc1.mp4";

export const VIDEO = [
	"<Video",
	"\tsrc={clip}",
	"\tsrcHvc1={clipHvc1}",
	'\talt="A test pattern"',
	">",
	"\tA video caption",
	"</Video>",
].join("\n");

export const ONE =
	'<Gallery>\n\t<Video src={clip} alt="A video in a gallery" />\n</Gallery>';

const MIXED = [
	"<Carousel>",
	'\t<Image alt="A picture beside a video" src={imga47d9fb73} />',
	'\t<Video src={clip} alt="A video beside a picture" />',
	"</Carousel>",
].join("\n");

const TWO = [
	"<Gallery>",
	'\t<Video src={clip} alt="First of two videos" />',
	'\t<Video src={clip} alt="Second of two videos" />',
	"</Gallery>",
].join("\n");

const VARIANT = [
	"",
	"### Videos",
	"",
	`import clip from "./${CLIP}";`,
	`import clipHvc1 from "./${HVC1}";`,
	"",
	VIDEO,
	"",
	BETWEEN,
	"",
	ONE,
	"",
	MIXED,
	"",
	TWO,
	"",
].join("\n");

export const variantOf = (real: string) => {
	if (!real.includes(ANCHOR)) throw new Error("the real post lost its anchor");
	return real.replace(ANCHOR, `${ANCHOR}${VARIANT}`);
};

const top = (page: Page, name: string) =>
	page.locator(`.postkit-content > [data-component="${name}"]`);

export const video = (page: Page) => top(page, "Video").first();
export const oneVideo = (page: Page) => top(page, "Gallery").first();
export const twoVideos = (page: Page) => top(page, "Gallery").nth(1);
export const mixed = (page: Page) => top(page, "Carousel").first();
export const image = (page: Page) => top(page, "Image").nth(1);

export const openVariant = async ({
	page,
	before,
	directory,
}: ContractContext) => {
	const fixture = useFixture("markdown");
	await copyFile(await parityMedia("clip"), path.join(directory, CLIP));
	await copyFile(await parityMedia("video"), path.join(directory, HVC1));
	const source = variantOf(before);
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save");
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
	return source;
};

export const blockMenu = async (page: Page, block: Locator) => {
	await hoverBlockStart(page, block);
	await page.getByRole("button", { name: "Block actions" }).click();
	const menu = page.locator(BLOCK_MENU);
	await expect(menu).toBeVisible();
	await settleFrames(page);
	return menu;
};

export const turnInto = async (page: Page, menu: Locator) => {
	await menu.getByRole("menuitem", { name: "Turn into" }).hover();
	const submenu = page.getByRole("menu", { name: "Turn into" });
	await expect(submenu).toBeVisible();
	await settleFrames(page);
	return submenu;
};

export const formRow = (submenu: Locator, label: string) =>
	submenu.getByRole("menuitemradio", { name: label, exact: true });

export const expectRows = async (submenu: Locator, labels: string[]) => {
	const rows = submenu.getByRole("menuitemradio");
	await expect(rows).toHaveCount(labels.length);
	for (const [index, label] of labels.entries())
		await expect(rows.nth(index)).toHaveAccessibleName(label);
};

export const openVideoSettings = async (page: Page) => {
	const menu = await blockMenu(page, video(page));
	await menu.getByRole("menuitem", { name: "Settings" }).click();
	const dialog = page.getByRole("dialog", { name: "Video settings" });
	await expect(dialog).toBeVisible();
	await settleFrames(page);
	return dialog;
};

export const displayAs = (dialog: Locator) =>
	dialog.getByRole("radiogroup", { name: "Display as" });

export const focusEditor = (page: Page) =>
	page.evaluate(() => window.__postkit!.view.focus());

export const selected = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const node = (selection as { node?: { type: { name: string } } }).node;
		return {
			node: node?.type.name ?? null,
			parent: selection.$from.parent.type.name,
		};
	});

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `video-forms.${name}.mdx`), "utf8");

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: `disk equals video-forms.${name}` })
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
