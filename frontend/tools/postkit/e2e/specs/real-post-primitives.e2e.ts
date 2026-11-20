import { expect, test, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "../helpers/editor";
import { visibleToastCounts } from "../helpers/toast-watch";
import {
	caretAtParagraphEnd,
	hoverText,
	readRealPost,
	realSource,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	ANCHOR,
	selectAnchorWord,
	conflictDialog,
	DISK_EDIT,
} from "../helpers/real-openers";

const selectionOf = (page: Page) =>
	page.evaluate(() => {
		const { selection, doc } = window.__postkit!.view.state;
		return {
			...selection.toJSON(),
			node: doc.nodeAt(selection.from)?.type.name,
		};
	});

test.describe("real post · shadcn primitives", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(async ({ page }) => {
		await page.unroute("**/_editor/save").catch(() => undefined);
		await resetRealPost(page);
	});

	test("a · the file-changed prompt is a shadcn AlertDialog", async ({
		page,
	}) => {
		const dialog = await conflictDialog(page);
		await expect(dialog).toHaveAttribute("data-slot", "alert-dialog-content");
		await expect(dialog).toHaveAttribute("aria-modal", "true");
		await expect(
			page.locator('[data-slot="alert-dialog-overlay"]'),
		).toHaveCount(1);
		await expect(
			dialog.getByRole("button", { name: "Keep mine" }),
		).toHaveAttribute("data-slot", "alert-dialog-cancel");
		await expect(
			dialog.getByRole("button", { name: "Load from disk" }),
		).toHaveAttribute("data-slot", "alert-dialog-action");
		await page.unroute("**/_editor/save");
		await dialog.getByRole("button", { name: "Load from disk" }).click();
		await expect(dialog).toHaveCount(0);
		await expect(page.locator(".postkit-content")).toContainText(DISK_EDIT);
		expect(await readRealPost()).toBe(`${await realSource()}\n${DISK_EDIT}\n`);
	});

	test("b · floating surfaces are positioned by bits-ui primitives", async ({
		page,
	}) => {
		const bar = await selectAnchorWord(page);
		await expect(bar).toHaveAttribute("data-toolbar-root", "");
		await expect(
			bar.locator("xpath=ancestor::*[@data-slot='popover-content']"),
		).toHaveCount(1);
		await page.keyboard.press("ArrowRight");
		await settleFrames(page);
		await hoverText(page, ANCHOR);
		const handle = page.locator("[data-postkit-handle]");
		await expect(handle).toBeVisible();
		await expect(handle.getByRole("button")).toHaveCount(1);
		const date = page.locator(".postkit-date time").first();
		await date.hover();
		const tip = page.locator('[data-slot="tooltip-content"]');
		await expect(tip).toBeVisible();
		await expect(tip).toContainText("UTC");
		await expect(page.locator(".postkit-date time[title]")).toHaveCount(0);
	});

	test("c · /emoji then Enter opens the emoji grid and inserts the pick", async ({
		page,
	}) => {
		const before = await readRealPost();
		const emojiCount = () =>
			page.evaluate(() => {
				let count = 0;
				window.__postkit!.view.state.doc.descendants((node) => {
					if (node.type.name === "emoji") count += 1;
				});
				return count;
			});
		const initial = await emojiCount();
		await caretAtParagraphEnd(page, ANCHOR);
		await page.keyboard.type("/emoji");
		await expect(page.getByRole("dialog", { name: "Insert" })).toBeVisible();
		await page.keyboard.press("Enter");
		const filter = page.getByPlaceholder("Filter emoji…");
		await expect(filter).toBeVisible();
		await expect(filter).toBeFocused();
		await page.keyboard.press("Enter");
		await expect(page.getByRole("dialog", { name: "Insert" })).toHaveCount(0);
		await expect.poll(emojiCount).toBe(initial + 1);
		await waitForSaved(page);
		await expect.poll(() => readRealPost()).not.toBe(before);
		expect(await readRealPost()).not.toContain("/emoji");
	});

	test("d · a failed body save shows one sonner toast until the save goes through", async ({
		page,
	}) => {
		let attempts = 0;
		await page.route("**/_editor/save", (route) => {
			attempts += 1;
			return route.abort();
		});
		await caretAtParagraphEnd(page, ANCHOR);
		await page.keyboard.type(" failing");
		const toast = page.locator("li[data-sonner-toast]:visible");
		await expect(toast).toHaveCount(1, { timeout: 15_000 });
		await expect(toast).toContainText("Server offline, retrying");
		await expect(toast).toHaveAttribute("data-type", "warning");
		await expect(
			page.locator(".postkit-status", { hasText: "Couldn't save" }),
		).toHaveCount(0);
		const counts = await visibleToastCounts(page);
		const seen = attempts;
		await expect
			.poll(() => attempts, { timeout: 15_000 })
			.toBeGreaterThanOrEqual(seen + 2);
		await settleFrames(page);
		expect(await counts.read()).toEqual([1]);
		await page.unroute("**/_editor/save");
		await waitForSaved(page);
		await expect(toast).toHaveCount(0, { timeout: 10_000 });
		await expect.poll(() => readRealPost()).toContain(" failing");
	});

	test("i · Escape keeps the component selected whether its inspector opened by click or key", async ({
		page,
	}) => {
		const embed = page
			.locator(
				'.postkit-content .postkit-component[data-component="Embed"]:not(.is-blank)',
			)
			.first();
		await embed.scrollIntoViewIfNeeded();
		const box = (await embed.boundingBox())!;
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		const inspector = page.getByRole("dialog", { name: "Embed settings" });
		await expect(inspector).toBeVisible();
		const selected = await selectionOf(page);
		expect(selected).toMatchObject({ type: "node", node: "embed" });
		for (const opener of ["second click", "Enter"]) {
			if (opener === "Enter") await page.keyboard.press("Enter");
			else
				await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
			await expect(inspector).toBeVisible();
			await expect(inspector.locator(":focus"), opener).toHaveCount(1);
			await page.keyboard.press("Escape");
			await expect(inspector).toHaveCount(0);
			await settleFrames(page);
			expect(await selectionOf(page), opener).toEqual(selected);
			await expect(embed).toHaveClass(/is-selected/);
		}
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		await expect(inspector).toBeVisible();
	});
});
