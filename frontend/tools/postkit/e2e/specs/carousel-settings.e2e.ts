import { expect, test, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import {
	openEditor,
	resetFixture,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import {
	e2eRoot,
	fixtureSource,
	readFixture,
	writeFixture,
} from "../helpers/server";
import { waitForDisk } from "../helpers/disk";
import {
	openRealPost,
	resetRealPost,
	writeRealPost,
} from "../helpers/real-post";
import { expectFormParity, openRenderable } from "../helpers/image-chain";
import { armChooser } from "../helpers/file-chooser";

test.use({ deviceScaleFactor: 2 });
test.describe.configure({ timeout: 240_000 });

const run = promisify(execFile);
const pictures = path.join(e2eRoot, "carousel-settings");

const BLANK = '<Carousel>\n\t<Image alt="" />\n</Carousel>\n';

const carousel = (page: Page) =>
	page.locator('.postkit-content [data-component="Carousel"]');
const carouselBlock = (source: string) =>
	source.slice(source.indexOf("<Carousel>"));

const openWith = async (page: Page, block: string) => {
	await writeFixture(`${await fixtureSource()}\n${block}`);
	await openEditor(page);
	await waitForRenders(page);
	await carousel(page).scrollIntoViewIfNeeded();
};

test.describe("carousel settings on the fixture", () => {
	test.afterEach(({ page }) => resetFixture(page));

	test("several uploads land in the hand-written form with real per-item progress", async ({
		page,
	}) => {
		await mkdir(pictures, { recursive: true });
		const files = await Promise.all(
			["#ef4444", "#22c55e", "#3b82f6"].map(async (color, index) => {
				const file = path.join(pictures, `item-${index}.png`);
				await run("magick", [
					"-size",
					"2000x1400",
					`xc:${color}`,
					"+noise",
					"Random",
					file,
				]);
				return file;
			}),
		);
		await openWith(page, BLANK);
		await page.evaluate(() => {
			const seen: Record<string, string[]> = {};
			const read = () => {
				for (const tile of Array.from(
					document.querySelectorAll("[data-upload-phase]"),
				)) {
					const name = tile.getAttribute("aria-label") ?? "";
					const percent = tile
						.querySelector("[role=progressbar]")
						?.getAttribute("aria-valuenow");
					const values = (seen[name] ??= []);
					if (percent && values.at(-1) !== percent) values.push(percent);
				}
			};
			new MutationObserver(read).observe(document.body, {
				subtree: true,
				childList: true,
				characterData: true,
				attributeFilter: ["aria-valuenow"],
			});
			(window as unknown as { tileSeen: typeof seen }).tileSeen = seen;
		});
		const { picked: chooser } = await armChooser(page);
		await carousel(page).getByRole("button", { name: "Choose files…" }).click();
		await (await chooser).setFiles(files);
		const tiles = carousel(page).locator("[data-upload-phase]");
		await expect(tiles).toHaveCount(3);
		await expect(tiles).toHaveCount(0, { timeout: 180_000 });
		const seen = await page.evaluate(
			() =>
				(window as unknown as { tileSeen: Record<string, string[]> }).tileSeen,
		);
		expect(Object.keys(seen)).toHaveLength(3);
		for (const values of Object.values(seen)) {
			const numbers = values.map(Number);
			expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
			expect(
				numbers.some((value) => value > 15 && value < 96),
				JSON.stringify(seen),
			).toBe(true);
		}
		await waitForSaved(page);
		const source = await waitForDisk(
			(text) => (carouselBlock(text).match(/src=\{/g) ?? []).length === 3,
			20_000,
		);
		const tail = source.slice(source.indexOf("Closing paragraph"));
		const form =
			/^Closing paragraph[^\n]*\n\n((?:import (img\w+) from "\.\/[0-9a-f]{16}\.avif";\n){3})\n<Carousel>\n((?:\t<Image src=\{img\w+\} alt="" \/>\n){3})<\/Carousel>\n$/.exec(
				tail,
			);
		expect(form, tail).not.toBeNull();
		const imported = [...form![1].matchAll(/import (\w+)/g)].map((m) => m[1]);
		const used = [...form![3].matchAll(/src=\{(\w+)\}/g)].map((m) => m[1]);
		expect(used).toEqual(imported);
		expect(await readFixture()).toBe(source);
	});
});

test.describe("carousel parity with several items", () => {
	test.afterEach(({ page }) => resetRealPost(page));

	test("a three-item carousel renders like the page, last item included", async ({
		page,
	}) => {
		await page.setViewportSize({ width: 720, height: 900 });
		const triple = `<Carousel>\n${'\t<Image alt="" src={imgf0a77f269} />\n'.repeat(3)}</Carousel>`;
		const renderable = await openRenderable(page);
		await writeRealPost(
			renderable.replace("\n## Images", `\n${triple}\n\n## Images`),
		);
		await openRealPost(page);
		await expectFormParity(page, "Carousel", 0, "carousel-three", [720, 1280]);
	});
});
