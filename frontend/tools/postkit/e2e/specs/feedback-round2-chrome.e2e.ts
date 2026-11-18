import { expect, test } from "@playwright/test";
import {
	openEditor,
	placeCaret,
	resetFixture,
	selectText,
	toolbar,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";
import { appendParagraph, fox } from "../helpers/surfaces";
import { quiesce } from "../helpers/settle";

test.describe("author feedback, second round (chrome)", () => {
	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("7 · surfaces are white on the cream theme with readable text", async ({
		page,
	}) => {
		await selectText(page, fox(page));
		const colors = await toolbar(page).evaluate((bar) => {
			const style = getComputedStyle(bar);
			return {
				background: style.backgroundColor,
				color: style.color,
				radius: style.borderRadius,
			};
		});
		expect(colors.background).toBe("rgb(255, 255, 255)");
		expect(colors.color).toBe("rgb(17, 17, 17)");
		expect(colors.radius).toBe("10px");
	});

	test("8 · menus toggle cleanly and the block menu offers turn-into as a submenu", async ({
		page,
	}) => {
		await placeCaret(page, fox(page));
		const grip = page.getByRole("button", { name: "Block actions" });
		await grip.click();
		await page.getByRole("menuitem", { name: "Insert below" }).click();
		const palette = page.getByRole("dialog", { name: "Insert" });
		await expect(palette).toBeVisible();
		await expect(palette.locator("[data-palette-group-heading]")).toHaveText([
			"Media",
			"Blocks",
			"Text",
		]);
		await grip.click();
		await expect(palette).toHaveCount(0);
		await page.getByRole("button", { name: "Block actions" }).click();
		const menu = page.getByRole("menu", { name: "Block actions" });
		await expect(
			menu.getByRole("menuitem", { name: "Edit component" }),
		).toHaveCount(0);
		await menu.getByRole("menuitem", { name: "Turn into" }).click();
		const submenu = page.getByRole("menu", { name: "Turn into" });
		const box = (await submenu.boundingBox())!;
		expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
		await page.keyboard.press("Escape");
		await page.keyboard.press("Escape");
		await expect(menu).toHaveCount(0);
		await page
			.locator('.postkit-content figure[data-component="Image"] img')
			.click();
		const inspector = page.getByRole("dialog", { name: "Image settings" });
		const field = inspector.locator(".postkit-field.is-inline", {
			hasText: /^Padded background/,
		});
		const layout = await field.evaluate(
			(element) => getComputedStyle(element).flexDirection,
		);
		expect(layout).toBe("row");
	});

	test("9 · quick saves never flash a status pill", async ({ page }) => {
		let visible = 0;
		await page.exposeFunction("postkitStatusSeen", () => (visible += 1));
		await page.evaluate(() => {
			const pill = document.querySelector(".postkit-status")!;
			new MutationObserver(() => {
				if (pill.textContent?.includes("Saving"))
					(
						window as unknown as { postkitStatusSeen: () => void }
					).postkitStatusSeen();
			}).observe(pill, {
				attributes: true,
				childList: true,
				characterData: true,
				subtree: true,
			});
		});
		await page.clock.install();
		await typeAtFixtureEnd(page, " quiet save");
		await waitForSaved(page);
		await page.clock.runFor(1200);
		await quiesce(page);
		expect(visible).toBe(0);
	});

	test("11 · code blocks are styled and highlighted with the site theme", async ({
		page,
	}) => {
		await appendParagraph(page);
		await page.keyboard.type("```");
		const block = page.locator(".postkit-content .postkit-code");
		await expect(block.locator("pre")).toHaveClass(
			/astro-code astro-code-themes min-light dark-plus/,
		);
		await page.keyboard.type("const answer = 42;");
		await block.locator(".postkit-code-lang").click({ force: true });
		await page.getByRole("option", { name: "ts", exact: true }).click();
		await expect(block.locator("code span[style]").first()).toBeVisible({
			timeout: 10_000,
		});
		expect(
			await block
				.locator("pre")
				.evaluate((element) => getComputedStyle(element).backgroundColor),
		).not.toBe("rgba(0, 0, 0, 0)");
		await waitForSaved(page);
		await waitForDisk((text) =>
			text.includes("```ts\nconst answer = 42;\n```"),
		);
	});
});
