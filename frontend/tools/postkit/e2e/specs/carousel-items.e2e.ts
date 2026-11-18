import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import {
	openEditor,
	resetFixture,
	settleFrames,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import {
	fixtureDirectory,
	fixtureSource,
	writeFixture,
} from "../helpers/server";
import { realPostFixture } from "../helpers/paths";
import { copyFile } from "node:fs/promises";
import path from "node:path";
import { waitForDisk } from "../helpers/disk";
import { buildSamples, dropFiles, samplePath } from "../helpers/upload";
import { shootStates } from "../helpers/upload-shots";
import { SAMPLE_FOLDER } from "../../media/fixtures/upload-samples";
import { holdMediaQueue } from "../helpers/media-lock";

holdMediaQueue();

test.use({ deviceScaleFactor: 2 });
test.describe.configure({ timeout: 180_000 });

const BLANK = '<Carousel>\n\t<Image alt="" />\n</Carousel>\n';
const THREE = [
	"<Carousel>",
	'\t<Image src={banner} alt="one" />',
	'\t<Image src={banner} alt="two" />',
	'\t<Image src={banner} alt="three" />',
	"</Carousel>",
	"",
].join("\n");

const TALL = [
	'import tall from "./tall.avif";',
	"",
	"<Carousel>",
	'\t<Image src={tall} alt="one" />',
	'\t<Image src={tall} alt="two" />',
	'\t<Image src={tall} alt="three" />',
	"</Carousel>",
	"",
].join("\n");

const withCarousel = async (block: string) => {
	await copyFile(
		path.join(realPostFixture, "a47d9fb733594a52-680w.avif"),
		path.join(fixtureDirectory, "tall.avif"),
	);
	await writeFixture(`${await fixtureSource()}\n${block}`);
};

const carousel = (page: Page) =>
	page.locator('.postkit-content [data-component="Carousel"]');
const items = (page: Page) =>
	carousel(page).locator('figure[data-component="Image"]');
const tiles = (page: Page) => carousel(page).locator("[data-upload-phase]");
const carouselBlock = (source: string) =>
	source.slice(source.indexOf("<Carousel>"), source.indexOf("</Carousel>"));
const altOrder = (source: string) =>
	[...carouselBlock(source).matchAll(/alt="(\w+)"/g)].map((match) => match[1]);

const open = async (page: Page, block: string) => {
	await withCarousel(block);
	await openEditor(page);
	await waitForRenders(page);
	await carousel(page).scrollIntoViewIfNeeded();
};

test.afterEach(({ page }) => resetFixture(page));

test.describe("uploading into a carousel", () => {
	test.skip(!existsSync(SAMPLE_FOLDER), `needs ${SAMPLE_FOLDER}`);
	test.beforeAll(async () => {
		test.setTimeout(120_000);
		await buildSamples();
	});

	test("Choose files on a blank carousel picks several files: one item each, the blank slot filled first", async ({
		page,
	}) => {
		await open(page, BLANK);
		const add = carousel(page).getByRole("button", { name: "Choose files…" });
		await expect(add).toBeVisible();
		await shootStates(page, "carousel-empty", carousel(page));
		const chooser = page.waitForEvent("filechooser");
		await add.click();
		const picker = await chooser;
		expect(picker.isMultiple()).toBe(true);
		await picker.setFiles(
			["samsung.jpg", "photo.webp", "screenshot.png"].map(samplePath),
		);
		await expect(tiles(page)).toHaveCount(3);
		await shootStates(page, "carousel-uploading", carousel(page));
		await expect(tiles(page)).toHaveCount(0, { timeout: 120_000 });
		await expect(items(page)).toHaveCount(3);
		await waitForSaved(page);
		const source = await waitForDisk(
			(text) => (carouselBlock(text).match(/src=\{/g) ?? []).length === 3,
			20_000,
		);
		expect(carouselBlock(source)).not.toContain('<Image alt="" />');
		await waitForRenders(page);
		await shootStates(page, "carousel-filled", carousel(page));
	});

	test("dropping several files onto a carousel appends one item per file", async ({
		page,
	}) => {
		await open(page, THREE);
		await dropFiles(page, items(page).first(), [
			samplePath("samsung.heic"),
			samplePath("still.gif"),
		]);
		await expect(tiles(page)).toHaveCount(2);
		await expect(tiles(page)).toHaveCount(0, { timeout: 120_000 });
		await expect(items(page)).toHaveCount(5);
		await waitForSaved(page);
		const source = await waitForDisk(
			(text) => (carouselBlock(text).match(/src=\{/g) ?? []).length === 5,
			20_000,
		);
		expect(altOrder(source)).toEqual(["one", "two", "three"]);
	});
});

test.describe("arranging carousel items", () => {
	const select = async (page: Page, alt: string) => {
		await items(page)
			.filter({ has: page.locator(`img[alt="${alt}"]`) })
			.locator(".img-container")
			.click();
		await settleFrames(page);
	};

	test("Alt+Arrow keys move the selected item and Backspace removes it", async ({
		page,
	}) => {
		await open(page, THREE);
		await select(page, "two");
		await page.keyboard.press("Alt+ArrowLeft");
		await waitForSaved(page);
		await waitForDisk((text) => altOrder(text).join() === "two,one,three");
		await page.keyboard.press("Alt+ArrowRight");
		await page.keyboard.press("Alt+ArrowRight");
		await waitForSaved(page);
		await waitForDisk((text) => altOrder(text).join() === "one,three,two");
		await page.keyboard.press("Backspace");
		await waitForSaved(page);
		await waitForDisk((text) => altOrder(text).join() === "one,three");
		await expect(items(page)).toHaveCount(2);
	});

	test("dragging an item sideways reorders the carousel", async ({ page }) => {
		await open(page, TALL);
		await waitForRenders(page);
		const item = (alt: string) =>
			items(page).filter({ has: page.locator(`img[alt="${alt}"]`) });
		const from = (await item("three").boundingBox())!;
		const to = (await item("one").boundingBox())!;
		await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await page.mouse.down();
		await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 12 });
		await expect(page.locator(".postkit-carousel-marker")).toBeVisible();
		await shootStates(page, "carousel-dragging", carousel(page));
		await page.mouse.up();
		await expect(page.locator(".postkit-carousel-marker")).toHaveCount(0);
		await waitForSaved(page);
		await waitForDisk((text) => altOrder(text).join() === "three,one,two");
	});
});
