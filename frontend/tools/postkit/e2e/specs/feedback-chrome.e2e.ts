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
import { waitForDisk } from "../helpers/disk";
import { fox, second } from "../helpers/surfaces";

test.describe("author feedback board", () => {
	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("6 · emojis open the picker on click and cannot be dragged", async ({
		page,
	}) => {
		const emoji = page.locator('.postkit-content [data-component="Emoji"]');
		await emoji.click();
		const picker = page.getByRole("dialog", { name: "Replace emoji" });
		await expect(picker).toBeVisible();
		expect(await picker.getByRole("option").count()).toBeGreaterThanOrEqual(19);
		await picker.getByRole("option", { name: "smarty" }).click();
		await expect(picker).toHaveCount(0);
		await expect(emoji.locator("img")).toHaveAttribute("alt", /smarty/);
		await waitForSaved(page);
		await waitForDisk((text) => text.includes('<Emoji icon="smarty" />'));
		expect(await emoji.locator("img").getAttribute("draggable")).toBe("false");
	});
	test("8 · every control is an SVG icon with an accessible name", async ({
		page,
	}) => {
		await selectText(page, fox(page));
		await toolbar(page).getByRole("button", { name: "Text style" }).click();
		const controls = page.locator(
			'.postkit-chrome button, [role="menu"] [role^="menuitem"]',
		);
		const report = await controls.evaluateAll((buttons) =>
			buttons.map((button) => ({
				label:
					button.getAttribute("aria-label") ?? button.textContent?.trim() ?? "",
				icon: Boolean(button.querySelector("svg, img")),
				pictographic: /\p{Extended_Pictographic}/u.test(
					button.textContent ?? "",
				),
			})),
		);
		expect(report.length).toBeGreaterThan(10);
		expect(
			report.filter(
				(entry) => !entry.icon || !entry.label || entry.pictographic,
			),
		).toEqual([]);
	});
	test("10 · all six heading levels are reachable", async ({ page }) => {
		await selectText(page, fox(page));
		await toolbar(page).getByRole("button", { name: "Text style" }).click();
		const menu = page.getByRole("menu", { name: "Text style" });
		for (const level of [1, 2, 3, 4, 5, 6])
			await expect(
				menu.getByRole("menuitemradio", { name: `Heading ${level}` }),
			).toBeVisible();
		await menu.getByRole("menuitemradio", { name: "Heading 5" }).click();
		await expect(page.locator(".postkit-content h5")).toContainText(
			"quick brown fox",
		);
		await placeCaret(page, second(page));
		await page.getByRole("button", { name: "Block actions" }).click();
		await page.getByRole("menuitem", { name: "Turn into" }).click();
		await page.getByRole("menuitemradio", { name: "Heading 3" }).click();
		await expect(page.locator(".postkit-content h3")).toContainText(
			"Second paragraph",
		);
		await waitForSaved(page);
		const source = await waitForDisk((text) =>
			text.includes("##### The quick"),
		);
		expect(source).toContain("### Second paragraph");
	});
});
