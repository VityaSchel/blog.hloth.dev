import { expect, test, type Page } from "@playwright/test";
import { settleFrames, snapshot, waitForSaved } from "../helpers/editor";
import {
	hoverBlockStart,
	readRealPost,
	resetRealPost,
} from "../helpers/real-post";
import { caretInChrome } from "../helpers/components";
import { surfaceRadii } from "../helpers/styles";
import { openOpaquePost, OPAQUE } from "../helpers/real-openers";

const EDITED = "{/* postkit-opaque-edited */}";

const openSourcePanel = async (page: Page) => {
	const block = page.locator(".postkit-content .postkit-opaque").first();
	await hoverBlockStart(page, block);
	await page.getByRole("button", { name: "Block actions" }).click();
	const menu = page.getByRole("menu", { name: "Block actions" });
	await expect(menu).toBeVisible();
	await menu.getByRole("menuitem", { name: "Edit source" }).click();
	const panel = page.getByRole("dialog", { name: "Block source" });
	await expect(panel).toBeVisible();
	await expect(panel).toHaveAttribute("data-slot", "dialog-content");
	await expect(panel.locator("textarea")).toHaveAttribute(
		"data-slot",
		"textarea",
	);
	await expect(page.locator('[data-slot="dialog-overlay"]')).toHaveCount(1);
	return panel;
};

test.describe("real post · opaque blocks", () => {
	test.beforeEach(({ page }) => openOpaquePost(page));

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · an unsupported block stays opaque, locked and handled", async ({
		page,
	}) => {
		const block = page.locator(".postkit-content .postkit-opaque").first();
		await expect(block).toHaveText(OPAQUE);
		await hoverBlockStart(page, block);
		await block.click({ position: { x: 12, y: 6 } });
		await settleFrames(page);
		expect(await caretInChrome(page)).toBe(false);
		expect((await snapshot(page)).selection.type).toBe("node");
		await page.keyboard.type("x");
		await settleFrames(page);
		await expect(block).toHaveText(OPAQUE);
	});

	test("b · Edit source rewrites the raw MDX on ⌘Enter", async ({ page }) => {
		const panel = await openSourcePanel(page);
		expect(await surfaceRadii(panel, "textarea, button")).toEqual({
			container: "10px",
			padding: "6px",
			controls: ["6px"],
		});
		const area = panel.getByRole("textbox", { name: "Block source" });
		await expect(area).toHaveValue(OPAQUE);
		await area.fill(EDITED);
		await area.press("Meta+Enter");
		await expect(panel).toHaveCount(0);
		await waitForSaved(page);
		const file = await readRealPost();
		expect(file).toContain(EDITED);
		expect(file).not.toContain(OPAQUE);
	});

	test("c · Edit source also saves on blur", async ({ page }) => {
		const panel = await openSourcePanel(page);
		const area = panel.getByRole("textbox", { name: "Block source" });
		await area.fill(EDITED);
		await area.blur();
		await settleFrames(page);
		await waitForSaved(page);
		expect(await readRealPost()).toContain(EDITED);
	});
});
