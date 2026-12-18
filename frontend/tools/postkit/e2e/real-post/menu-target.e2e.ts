import { expect, test, type Page } from "@playwright/test";
import { placeCaret, settleFrames, waitForSaved } from "../helpers/editor";
import {
	hoverText,
	openRealPost,
	readRealPost,
	resetRealPost,
} from "../helpers/real-post";
import { MOD } from "../helpers/block-selection";

const X = "Itatur? Quiatae cullecum";
const Y = "Xerum, quo qui aut";
const Z = "Bonked again";
const HEADING = "## Images";
const WIDTHS = [720, 1280];

const lineOf = (source: string, start: string) =>
	source.split("\n").find((line) => line.startsWith(start))!;

const blockMenu = (page: Page) =>
	page.getByRole("menu", { name: "Block actions" });

const paragraphOf = (page: Page, text: string) =>
	page.locator(".postkit-content p", { hasText: text }).first();

const hotkeyMenu = async (page: Page, text: string) => {
	await placeCaret(page, paragraphOf(page, text));
	await page.keyboard.press(`${MOD}+Slash`);
	await expect(blockMenu(page)).toBeVisible();
};

const gripMenu = async (page: Page, text: string) => {
	await hoverText(page, text);
	await page.getByRole("button", { name: "Block actions" }).click();
	await expect(blockMenu(page)).toBeVisible();
};

const clickOutside = async (page: Page) => {
	const heading = page.locator(".postkit-content h2", { hasText: "Paragraph" });
	const box = (await heading.boundingBox())!;
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

const choose = async (page: Page, action: string) => {
	await blockMenu(page).getByRole("menuitem", { name: action }).click();
	await expect(blockMenu(page)).toHaveCount(0);
	await settleFrames(page);
	await waitForSaved(page);
};

const expectDisk = (expected: string) =>
	expect.poll(() => readRealPost(), { timeout: 10_000 }).toBe(expected);

for (const width of WIDTHS)
	test.describe(`real post · block menu target at ${width}`, () => {
		test.use({ viewport: { width, height: 900 } });

		test.beforeEach(({ page }) => openRealPost(page));

		test.afterEach(({ page }) => resetRealPost(page));

		test("a · ⌘/ on X, Esc, then the grip on Y deletes Y and leaves X", async ({
			page,
		}) => {
			const before = await readRealPost();
			await hotkeyMenu(page, X);
			await page.keyboard.press("Escape");
			await expect(blockMenu(page)).toHaveCount(0);
			await settleFrames(page);
			await gripMenu(page, Y);
			await choose(page, "Delete");
			await expect(paragraphOf(page, Y)).toHaveCount(0);
			await expect(paragraphOf(page, X)).toHaveCount(1);
			await expectDisk(before.replace(`${lineOf(before, Y)}\n\n`, ""));
		});

		test("b · the grip on X closed by a click outside, then ⌘/ on Z moves Z down and the grip on Y deletes Y", async ({
			page,
		}) => {
			const before = await readRealPost();
			const z = lineOf(before, Z);
			await gripMenu(page, X);
			await clickOutside(page);
			await expect(blockMenu(page)).toHaveCount(0);
			await settleFrames(page);
			await hotkeyMenu(page, Z);
			await choose(page, "Move down");
			const moved = before.replace(
				`${z}\n\n${HEADING}\n`,
				`${HEADING}\n\n${z}\n`,
			);
			expect(moved).not.toBe(before);
			await expectDisk(moved);
			await gripMenu(page, Y);
			await choose(page, "Delete");
			await expectDisk(moved.replace(`${lineOf(before, Y)}\n\n`, ""));
			await expect(paragraphOf(page, X)).toHaveCount(1);
			await expect(paragraphOf(page, Z)).toHaveCount(1);
		});

		test("c · ⌘/ on a block scrolled above the fold brings its grip on screen", async ({
			page,
		}) => {
			const paragraph = paragraphOf(page, Y);
			await paragraph.scrollIntoViewIfNeeded();
			const height = (await paragraph.boundingBox())!.height;
			const above = Math.min(100, height - 40);
			await page.evaluate(
				(by) => window.scrollBy(0, by),
				(await paragraph.boundingBox())!.y + above,
			);
			const box = (await paragraph.boundingBox())!;
			expect(box.y).toBeLessThan(-above + 2);
			await page.mouse.click(box.x + 40, box.y + box.height - 12);
			await page.keyboard.press(`${MOD}+Slash`);
			await expect(blockMenu(page)).toBeVisible();
			await settleFrames(page);
			const grip = (await page
				.getByRole("button", { name: "Block actions" })
				.boundingBox())!;
			const menu = (await blockMenu(page).boundingBox())!;
			expect(grip.y).toBeGreaterThanOrEqual(0);
			expect(menu.y).toBeGreaterThanOrEqual(grip.y + grip.height - 1);
			expect(menu.y + menu.height).toBeLessThanOrEqual(900);
			const before = await readRealPost();
			await choose(page, "Delete");
			await expectDisk(before.replace(`${lineOf(before, Y)}\n\n`, ""));
		});
	});
