import { expect, test, type Locator } from "@playwright/test";
import { resetRealPost, openRealPost } from "../helpers/real-post";
import {
	MENU_TIER,
	expectConcentric,
	geometry,
	shootThemes,
	type Corner,
} from "../helpers/styles";
import { palette as openRealPalette } from "../helpers/real-openers";

const SHELL = '[data-slot="input-group"]';
const expectCorners = async (
	label: string,
	surface: Locator,
	control: string,
	corners: Corner[],
) => {
	for (const corner of corners)
		expectConcentric(
			`${label} ${corner}`,
			await geometry(surface, control, corner),
			MENU_TIER,
		);
};

const bottomRows = (palette: Locator) =>
	palette.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const list = element
			.querySelector("[data-postkit-palette-list]")!
			.getBoundingClientRect();
		const rows = Array.from(
			element.querySelectorAll('[data-slot="palette-row"]'),
		)
			.map((row) => row.getBoundingClientRect())
			.filter((row) => row.height > 0);
		const visible = rows.filter(
			(row) => row.top >= list.top - 0.5 && row.bottom <= list.bottom + 0.5,
		);
		const last = visible[visible.length - 1];
		const round = (value: number) => Math.round(value);
		return {
			left: round(last.left - box.left),
			right: round(box.right - last.right),
		};
	});

const hintInsets = (palette: Locator) =>
	palette.evaluate((element) => {
		const right = element.getBoundingClientRect().right;
		return Array.from(
			element.querySelectorAll('[data-slot="palette-row"]'),
			(item) => {
				const hint = item.querySelector('[data-slot="shortcut"]');
				return hint
					? Math.round(right - hint.getBoundingClientRect().right)
					: -1;
			},
		);
	});

const cardOf = (toast: Locator) =>
	toast.evaluate((element) => {
		const style = getComputedStyle(element);
		return {
			tall: element.getBoundingClientRect().height >= 44,
			padding: [
				style.paddingTop,
				style.paddingRight,
				style.paddingBottom,
				style.paddingLeft,
			],
			radius: [style.borderTopLeftRadius, style.borderBottomRightRadius],
			shadow: style.boxShadow !== "none",
		};
	});

const CARD = {
	tall: true,
	padding: ["12px", "12px", "12px", "12px"],
	radius: ["10px", "10px"],
	shadow: true,
};

const accentOf = (surface: Locator) =>
	surface.evaluate((element) => {
		const probe = document.createElement("div");
		probe.style.backgroundColor = "var(--accent)";
		element.append(probe);
		const color = getComputedStyle(probe).backgroundColor;
		probe.remove();
		return color;
	});

test.describe("real post · palette and toast geometry", () => {
	test.use({ deviceScaleFactor: 2 });

	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(async ({ page }) => {
		await page.unroute("**/_editor/frontmatter").catch(() => undefined);
		await resetRealPost(page);
	});

	test("a · the palette is concentric at all four corners, in both states", async ({
		page,
	}) => {
		const palette = await openRealPalette(page);
		await expectCorners("palette", palette, SHELL, ["top-left", "top-right"]);
		expect(await bottomRows(palette)).toEqual({ left: 4, right: 4 });
		const selected = palette.locator(
			'[data-slot="palette-row"][data-selected]',
		);
		await expect(selected).toHaveCSS(
			"background-color",
			await accentOf(palette),
		);
		const alignment = await palette.evaluate((element) => {
			const input = element.querySelector("input")!;
			const label = element.querySelector(
				'[data-slot="palette-row"] [data-slot="command-row"] > span',
			)!;
			const start =
				input.getBoundingClientRect().left +
				parseFloat(getComputedStyle(input).paddingLeft);
			return Math.round(label.getBoundingClientRect().left - start);
		});
		expect(Math.abs(alignment)).toBeLessThanOrEqual(1);
		const insets = (await hintInsets(palette)).filter((inset) => inset >= 0);
		expect(insets.length).toBeGreaterThanOrEqual(10);
		expect(new Set(insets)).toEqual(new Set([12]));
		await shootThemes(page, palette, "real-palette");

		await palette.getByRole("option", { name: /Emoji/ }).first().click();
		await expect(palette.getByPlaceholder("Filter emoji…")).toBeVisible();
		await expectCorners("palette-emoji", palette, SHELL, [
			"top-left",
			"top-right",
		]);
		await shootThemes(page, palette, "real-palette-emoji");
	});

	test("b · the failure toast is the radius-10 E1 card in both themes", async ({
		page,
	}) => {
		await page.route("**/_editor/frontmatter", (route) =>
			route.fulfill({ status: 500, body: "" }),
		);
		await page.getByRole("button", { name: "Edit read time" }).click();
		const input = page.getByLabel("Read time in minutes");
		await input.fill("42");
		await input.press("Enter");
		const toast = page.locator("li[data-sonner-toast]:visible");
		await expect(toast).toHaveCount(1, { timeout: 15_000 });
		await expect(toast).toHaveClass(/cn-toast/);
		await expect(toast).toHaveCSS("border-top-left-radius", "10px");
		expect(await cardOf(toast)).toEqual(CARD);
		await page.emulateMedia({ colorScheme: "dark" });
		expect(await cardOf(toast)).toEqual(CARD);
		await page.emulateMedia({ colorScheme: "light" });
		await shootThemes(page, toast, "real-toast");
	});
});
