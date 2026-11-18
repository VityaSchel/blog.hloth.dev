import { expect, test, type Page } from "@playwright/test";
import { openEditor, resetFixture, waitForRenders } from "../helpers/editor";
import { codeSlug } from "../helpers/server";
import { appendParagraph } from "../helpers/surfaces";
import { ignoreContentReloads } from "../helpers/hmr";

type Box = { radius: string; padding: string; background: string };

const measure = (page: Page, selector: string): Promise<Box> =>
	page.evaluate((css) => {
		const style = getComputedStyle(document.querySelector(css)!);
		return {
			radius: style.borderRadius,
			padding: style.padding,
			background: style.backgroundColor,
		};
	}, selector);

const inBothThemes = async (page: Page, selector: string) => {
	const light = await measure(page, selector);
	await page.emulateMedia({ colorScheme: "dark" });
	const dark = await measure(page, selector);
	await page.emulateMedia({ colorScheme: "light" });
	return { light, dark };
};

test.describe("pivot · code blocks", () => {
	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("c · a code block matches the rendered post and scrolls inside its pre", async ({
		page,
		context,
	}) => {
		const rendered = await context.newPage();
		await ignoreContentReloads(rendered);
		await rendered.goto(`/${codeSlug}`);
		await expect(rendered.locator("pre.astro-code")).toBeVisible();
		const production = await inBothThemes(rendered, "pre.astro-code");
		await rendered.close();

		await openEditor(page);
		await waitForRenders(page);
		await appendParagraph(page);
		await page.keyboard.type("```");
		await page.keyboard.type("x".repeat(300));
		const block = page.locator(".postkit-content .postkit-code");
		await expect(block).toBeVisible();

		expect(
			await inBothThemes(page, ".postkit-content .postkit-code > pre"),
		).toEqual(production);

		const metrics = await block.evaluate((element) => {
			const pre = element.querySelector("pre")!;
			return { scroll: pre.scrollWidth, client: pre.clientWidth };
		});
		expect(metrics.scroll).toBeGreaterThan(metrics.client);
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= window.innerWidth,
			),
		).toBe(true);

		await block.hover();
		const chip = block.locator(".postkit-code-lang");
		const before = (await chip.boundingBox())!;
		await block.evaluate((element) => {
			element.querySelector("pre")!.scrollLeft = 200;
		});
		const after = (await chip.boundingBox())!;
		expect(Math.round(after.x + after.width)).toBe(
			Math.round(before.x + before.width),
		);
	});
});
