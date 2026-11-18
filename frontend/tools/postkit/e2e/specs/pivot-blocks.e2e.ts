import { expect, test } from "@playwright/test";
import {
	blockHandle,
	hoverBlock,
	openEditor,
	resetFixture,
	settleFrames,
	waitForRenders,
} from "../helpers/editor";
import { appendParagraph, fox, second } from "../helpers/surfaces";
import {
	BOTTOM_GAP,
	expectKeepsPlace,
	firstLine,
	parkNearBottom,
} from "../helpers/bounds";
import { centerOf, liftGrip } from "../helpers/drag";

test.describe("pivot · block chrome", () => {
	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("g · the handle rides the gutter, hides on keydown and returns on mousemove", async ({
		page,
	}) => {
		const block = second(page);
		await hoverBlock(page, block);
		const handle = (await blockHandle(page).boundingBox())!;
		const column = (await block.boundingBox())!;
		const line = await firstLine(block);
		expect(
			Math.abs(handle.y + handle.height / 2 - (line.top + line.height / 2)),
		).toBeLessThanOrEqual(2);
		expect(handle.x + handle.width).toBeLessThanOrEqual(column.x - 4);
		expect(handle.x).toBeGreaterThanOrEqual(4);
		await page.keyboard.press("Shift");
		await expect(blockHandle(page)).toHaveCount(0);
		await page.mouse.move(column.x + 40, column.y + 4);
		await expect(blockHandle(page)).toBeVisible();
	});

	test("h · turn into survives a diagonal walk into the submenu", async ({
		page,
	}) => {
		await hoverBlock(page, second(page));
		await page.getByRole("button", { name: "Block actions" }).click();
		const trigger = page.getByRole("menuitem", { name: "Turn into" });
		await trigger.hover();
		const submenu = page.getByRole("menu", { name: "Turn into" });
		const heading = submenu.getByRole("menuitemradio", { name: "Heading 2" });
		await expect(heading).toBeVisible();
		const end = await centerOf(heading);
		await page.mouse.move(end.x, end.y, { steps: 6 });
		await expect(submenu).toBeVisible();
		await heading.click();
		await expect(
			page.locator(".postkit-content h2", { hasText: "Second paragraph" }),
		).toHaveCount(1);
	});

	test("the grip drags a block above its neighbour", async ({ page }) => {
		await hoverBlock(page, second(page));
		const grip = (await page
			.getByRole("button", { name: "Block actions" })
			.boundingBox())!;
		const above = (await fox(page).boundingBox())!;
		await liftGrip(page, grip);
		await page.mouse.move(above.x + 8, above.y + 4, { steps: 12 });
		await settleFrames(page);
		await page.mouse.up();
		await expect(page.locator(".postkit-content > p").first()).toContainText(
			"Second paragraph",
		);
	});

	test("the slash menu filters on the text typed after it", async ({
		page,
	}) => {
		await appendParagraph(page);
		await page.keyboard.type("/");
		const palette = page.getByRole("dialog", { name: "Insert" });
		await expect(palette).toBeVisible();
		await page.keyboard.type("call");
		await expect(palette.getByRole("option").first()).toContainText("Callout");
		await page.keyboard.press("Enter");
		await expect(
			page.locator('.postkit-content [data-component="Callout"]'),
		).toHaveCount(2);
	});

	test("Escape closes the slash menu and keeps the typed text", async ({
		page,
	}) => {
		await appendParagraph(page);
		await page.keyboard.type("/");
		const palette = page.getByRole("dialog", { name: "Insert" });
		await expect(palette).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(palette).toHaveCount(0);
		await expect(page.locator(".postkit-content p").last()).toHaveText("/");
	});

	test("b · palette, block menu and slash menu open at the viewport bottom without scrolling", async ({
		page,
	}) => {
		const palette = page.getByRole("dialog", { name: "Insert" });
		const last = () => page.locator(".postkit-content p").last();
		expect(await parkNearBottom(last())).toBeLessThanOrEqual(BOTTOM_GAP);
		await hoverBlock(page, last());
		await expectKeepsPlace(
			page,
			"Insert",
			() => page.getByRole("button", { name: "Insert below" }).click(),
			palette,
		);

		expect(await parkNearBottom(last())).toBeLessThanOrEqual(BOTTOM_GAP);
		await hoverBlock(page, last());
		await expectKeepsPlace(
			page,
			"Block actions",
			() => page.getByRole("button", { name: "Block actions" }).click(),
			page.getByRole("menu", { name: "Block actions" }),
		);

		await appendParagraph(page);
		expect(await parkNearBottom(last())).toBeLessThanOrEqual(BOTTOM_GAP);
		await expectKeepsPlace(
			page,
			"Slash",
			() => page.keyboard.type("/"),
			palette,
		);
	});
});
