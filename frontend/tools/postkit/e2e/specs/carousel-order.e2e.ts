import { expect, test, type Page } from "@playwright/test";
import { copyFile } from "node:fs/promises";
import path from "node:path";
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
	readFixture,
	writeFixture,
} from "../helpers/server";
import { realPostFixture } from "../helpers/paths";
import { waitForDisk } from "../helpers/disk";
import { grabHandle } from "../helpers/drag";
import { dropFiles } from "../helpers/upload";
import { shootStates } from "../helpers/upload-shots";
import { carouselColors, colorPng } from "../helpers/carousel-colors";
import { holdMediaQueue } from "../helpers/media-lock";

holdMediaQueue();

test.use({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
test.describe.configure({ timeout: 240_000 });

const renamed = async (file: Promise<string>, name: string) => {
	const target = path.join(path.dirname(await file), name);
	await copyFile(await file, target);
	return target;
};

const BLANK = '<Carousel>\n\t<Image alt="" />\n</Carousel>\n';
const items3 = (src: string) =>
	["one", "two", "three"].map((alt) => `\t<Image src={${src}} alt="${alt}" />`);
const THREE = ["<Carousel>", ...items3("banner"), "</Carousel>", ""].join("\n");
const TALL = [
	'import tall from "./tall.avif";',
	"",
	"<Carousel>",
	...items3("tall"),
	"</Carousel>",
	"",
].join("\n");

const carousel = (page: Page) =>
	page.locator('.postkit-content [data-component="Carousel"]');
const items = (page: Page) =>
	carousel(page).locator('figure[data-component="Image"]');
const item = (page: Page, alt: string) =>
	items(page).filter({ has: page.locator(`img[alt="${alt}"]`) });
const tiles = (page: Page) => carousel(page).locator("[data-upload-phase]");
const srcCount = (source: string) =>
	(source.slice(source.indexOf("<Carousel>")).match(/src=\{/g) ?? []).length;
const altOrder = (source: string) =>
	[...source.slice(source.indexOf("<Carousel>")).matchAll(/alt="(\w+)"/g)].map(
		(match) => match[1],
	);

const open = async (page: Page, block: string) => {
	await copyFile(
		path.join(realPostFixture, "a47d9fb733594a52-680w.avif"),
		path.join(fixtureDirectory, "tall.avif"),
	);
	await writeFixture(`${await fixtureSource()}\n${block}`);
	await openEditor(page);
	await waitForRenders(page);
	await carousel(page).scrollIntoViewIfNeeded();
};

test.describe("carousel order on the fixture", () => {
	test.afterEach(({ page }) => resetFixture(page));

	test("picked files land in pick order even when a later file finishes first", async ({
		page,
	}) => {
		const files = [
			await renamed(colorPng("blue", 300, 200), "pick10-blue.png"),
			await renamed(colorPng("red", 2400, 1600), "pick1-red.png"),
			await renamed(colorPng("green", 300, 200), "pick2-green.png"),
		];
		await open(page, BLANK);
		const chooser = page.waitForEvent("filechooser");
		await carousel(page).getByRole("button", { name: "Choose files…" }).click();
		await (await chooser).setFiles(files);
		await expect(tiles(page)).toHaveCount(3);
		const first = (await tiles(page).first().boundingBox())!;
		expect(first.x).toBeGreaterThanOrEqual(0);
		expect(first.x + first.width).toBeLessThanOrEqual(720);
		await shootStates(page, "carousel-order-uploading", carousel(page));
		await expect(tiles(page)).toHaveCount(0, { timeout: 180_000 });
		await waitForSaved(page);
		const source = await waitForDisk((text) => srcCount(text) === 3, 20_000);
		expect(await carouselColors(source)).toEqual(["red", "green", "blue"]);
		const grip = await grabHandle(page, carousel(page));
		await page.mouse.click(grip.x + grip.width / 2, grip.y + grip.height / 2);
		await page.getByRole("menuitem", { name: "Settings" }).click();
		const rows = page
			.getByRole("dialog", { name: "Carousel settings" })
			.getByRole("group", { name: "Carousel items" })
			.getByRole("listitem");
		await expect(rows).toHaveCount(3);
		await expect(rows.nth(1)).toContainText("pick2-green.png");
		await expect
			.poll(() =>
				rows.evaluateAll((list) =>
					list.map((row) =>
						(
							row.querySelector("span[aria-hidden]") as HTMLElement
						).style.backgroundImage.startsWith("url("),
					),
				),
			)
			.toEqual([true, true, true]);
	});

	test("dropped files are appended in natural name order", async ({ page }) => {
		const files = [
			await renamed(colorPng("magenta", 300, 200), "drop2-magenta.png"),
			await renamed(colorPng("yellow", 2400, 1600), "drop1-yellow.png"),
		];
		await open(page, THREE);
		await dropFiles(page, items(page).first(), files);
		await expect(tiles(page)).toHaveCount(2);
		await expect(tiles(page)).toHaveCount(0, { timeout: 180_000 });
		await waitForSaved(page);
		const source = await waitForDisk((text) => srcCount(text) === 5, 20_000);
		expect(altOrder(source)).toEqual(["one", "two", "three"]);
		expect(await carouselColors(source)).toEqual([
			"banner",
			"banner",
			"banner",
			"yellow",
			"magenta",
		]);
	});

	test("Backspace on the only item saves the hand-written blank", async ({
		page,
	}) => {
		const base = await fixtureSource();
		await open(
			page,
			'<Carousel>\n\t<Image src={banner} alt="one" />\n</Carousel>\n',
		);
		await item(page, "one").locator(".img-container").click();
		await settleFrames(page);
		await page.keyboard.press("Backspace");
		await waitForSaved(page);
		await waitForDisk((text) => text === `${base}\n${BLANK}`);
	});

	test("Escape during an item drag cancels it", async ({ page }) => {
		await open(page, TALL);
		const from = (await item(page, "one").boundingBox())!;
		const to = (await item(page, "three").boundingBox())!;
		await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
		await page.mouse.down();
		await page.mouse.move(to.x + to.width - 10, to.y + to.height / 2, {
			steps: 12,
		});
		await expect(page.locator(".postkit-carousel-marker")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.locator(".postkit-carousel-marker")).toHaveCount(0);
		await page.mouse.up();
		await settleFrames(page);
		await waitForSaved(page);
		expect(altOrder(await readFixture())).toEqual(["one", "two", "three"]);
	});
});
