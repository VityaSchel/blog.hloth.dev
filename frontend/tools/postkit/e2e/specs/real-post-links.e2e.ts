import { expect, test, type Page } from "@playwright/test";
import {
	settleFrames,
	snapshot,
	syncSelection,
	waitForSaved,
} from "../helpers/editor";
import {
	HEADINGS,
	headingIds,
	openLink,
	pickerSlugs,
	pageHeadingIds,
} from "../helpers/links";
import {
	readRealPost,
	realSlug,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import { openRendered, PAGE_SURFACE } from "../helpers/parity";

const HEADING = ".postkit-content h2#headings";

const headingSpan = (page: Page) =>
	page.evaluate((css) => {
		const view = window.__postkit!.view;
		const heading = document.querySelector(css)!;
		const start = view.posAtDOM(heading, 0);
		return { start, end: start + (heading.textContent ?? "").length };
	}, HEADING);

const caret = async (page: Page) => (await snapshot(page)).selection;

const expectCaret = (page: Page, at: number) =>
	expect.poll(async () => (await caret(page)).from).toBe(at);

test.describe("real post · section links", () => {
	test.beforeEach(async ({ page }) => {
		await writeRealPost();
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("b · headings have no anchor links and keep the page ids", async ({
		page,
		context,
	}) => {
		await expect(page.locator(`.postkit-content ${HEADINGS} a`)).toHaveCount(0);
		await expect(
			page.locator('.postkit-content a[aria-label="Link to heading"]'),
		).toHaveCount(0);
		const editor = await headingIds(page, ".postkit-content");
		const rendered = await pageHeadingIds(context);
		expect(editor.length).toBeGreaterThan(20);
		expect(editor).toEqual(rendered);
	});

	test("b · the caret moves through a heading without jumps", async ({
		page,
	}) => {
		const heading = page.locator(HEADING);
		await heading.scrollIntoViewIfNeeded();
		const { start, end } = await headingSpan(page);
		const box = (await heading.boundingBox())!;
		const clicks = [box.width - 4, box.width / 2 + 40, box.width - 4];
		const landed: number[] = [];
		for (const x of clicks) {
			await heading.click({ position: { x, y: box.height / 2 } });
			await syncSelection(page);
			const selection = await caret(page);
			expect(selection.type).toBe("text");
			landed.push(selection.from);
		}
		expect(landed).toEqual([end, end, end]);
		for (let step = 1; step <= end - start; step += 1) {
			await page.keyboard.press("ArrowLeft");
			await expectCaret(page, end - step);
		}
		for (let step = 1; step <= end - start; step += 1) {
			await page.keyboard.press("ArrowRight");
			await expectCaret(page, start + step);
		}
		await page.keyboard.press("ArrowRight");
		await expect.poll(async () => (await caret(page)).from).not.toBe(end);
		const after = (await caret(page)).from;
		expect(after).toBeGreaterThan(end);
		expect(after).toBeLessThanOrEqual(end + 3);
	});

	test("b · the link popover links a selection to a section the page resolves", async ({
		page,
		context,
	}) => {
		const pageIds = await pageHeadingIds(context);
		let dialog = await openLink(page);
		const sections = dialog.getByRole("option");
		expect(pageIds.length).toBeGreaterThan(20);
		expect(await pickerSlugs(dialog)).toEqual(pageIds);
		await expect(
			sections.filter({ hasText: "#code-blocks" }).first(),
		).toContainText("Code Blocks");
		const input = dialog.getByRole("textbox", { name: "Link URL" });
		await input.fill("#tabl");
		await expect(sections.first()).toContainText("#tables");
		await input.press("ArrowDown");
		await input.press("Enter");
		await expect(dialog).toHaveCount(0);
		const link = page.locator('.postkit-content a[href="#tables"]');
		await expect(link).toHaveCount(1);

		dialog = await openLink(page);
		await expect(dialog.locator("[data-link-section]")).toContainText("Tables");
		await dialog
			.getByRole("option")
			.filter({ hasText: "#code-blocks" })
			.first()
			.click();
		await expect(dialog).toHaveCount(0);
		await expect(
			page.locator('.postkit-content a[href="#code-blocks"]'),
		).toHaveCount(1);
		await expect(link).toHaveCount(0);
		await waitForSaved(page);
		expect(await readRealPost()).toContain("](#code-blocks)");

		const saved = await openRendered(context, realSlug);
		const resolved = await saved.evaluate((root) => {
			const article = document.querySelector(root)!;
			const anchor = article.querySelector('a[href="#code-blocks"]');
			const target = document.getElementById("code-blocks");
			return {
				anchor: anchor?.textContent?.length ?? 0,
				target: target?.tagName ?? null,
				inside: Boolean(target && article.contains(target)),
			};
		}, PAGE_SURFACE.root);
		await saved.close();
		expect(resolved.anchor).toBeGreaterThan(0);
		expect(resolved).toMatchObject({ target: "H2", inside: true });
	});

	test("b · a long section name fits the popover and a hovered section highlights", async ({
		page,
	}) => {
		let dialog = await openLink(page);
		const input = dialog.getByRole("textbox", { name: "Link URL" });
		await input.fill("#other-elements");
		await input.press("ArrowDown");
		await input.press("Enter");
		await expect(dialog).toHaveCount(0);
		await waitForSaved(page);
		dialog = await openLink(page);
		const line = dialog.locator("[data-link-section]");
		await expect(line).toContainText("Other Elements");
		const fit = await line.evaluate((element) => {
			const popover = element.closest('[role="dialog"]')!;
			const style = getComputedStyle(popover);
			const inner =
				popover.getBoundingClientRect().right -
				Number.parseFloat(style.paddingRight) -
				Number.parseFloat(style.borderRightWidth);
			const spans = Array.from(element.querySelectorAll("span"));
			return {
				inner,
				right: Math.max(
					...Array.from(
						element.children,
						(c) => c.getBoundingClientRect().right,
					),
				),
				truncated: spans.some((span) => span.scrollWidth > span.clientWidth),
				title: element.getAttribute("title") ?? "",
			};
		});
		console.log(`[section-line] ${JSON.stringify(fit)}`);
		expect(fit.right).toBeLessThanOrEqual(fit.inner + 0.5);
		expect(fit.truncated).toBe(true);
		expect(fit.title).toContain("Links to “Other Elements");
		const options = dialog.getByRole("option");
		const checked = await options.evaluateAll((all) =>
			all.findIndex((option) => option.getAttribute("data-checked") === "true"),
		);
		expect(checked).toBeGreaterThan(0);
		const hovered = options.nth(checked - 1);
		await hovered.hover();
		await settleFrames(page);
		const paint = await hovered.evaluate((element) => ({
			background: getComputedStyle(element).backgroundColor,
			selected: element.hasAttribute("data-selected"),
		}));
		console.log(`[section-hover] ${JSON.stringify(paint)}`);
		expect(paint.background).not.toBe("rgba(0, 0, 0, 0)");
		expect(paint.background).not.toBe("transparent");
		await page.keyboard.press("Escape");
	});
});
