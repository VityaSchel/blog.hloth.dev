import { expect, type Locator, type Page } from "@playwright/test";
import { press } from "../contracts/keys";
import { settleFrames } from "./editor";

export const INSPECTOR_PRESSES = ["region.next", "region.previous"];
export const PEEK_HEIGHT = 40;

export const peekBar = (page: Page) => page.locator("[data-postkit-peek]");
export const inspectorPanel = (page: Page) =>
	page.locator("[data-postkit-inspector]");
export const inspectorTitle = (scope: Locator) => scope.locator("h2").first();

type Focus = { inPanel: boolean; inEditor: boolean; id: string };

export const focusState = (page: Page): Promise<Focus> =>
	page.evaluate(() => {
		const active = document.activeElement;
		return {
			inPanel: Boolean(active?.closest("[data-postkit-inspector]")),
			inEditor: Boolean(active?.closest(".ProseMirror")),
			id: active?.id ?? "",
		};
	});

export const selectionKind = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		return (selection.toJSON() as { type: string }).type;
	});

export const paragraphBoxes = (page: Page) =>
	page.evaluate(() =>
		Array.from(document.querySelectorAll(".postkit-content > p")).map(
			(element) => {
				const rect = element.getBoundingClientRect();
				return [
					Math.round(rect.left),
					Math.round(rect.width),
					Math.round(rect.height),
				];
			},
		),
	);

export const expectNoReflow = async (page: Page, run: () => Promise<void>) => {
	const before = await paragraphBoxes(page);
	await run();
	await settleFrames(page);
	expect(await paragraphBoxes(page), "the article does not reflow").toEqual(
		before,
	);
};

export const expectPeekOnly = async (page: Page, title?: string | RegExp) => {
	const bar = peekBar(page);
	await expect(bar, "a click shows the 40-px peek bar").toBeVisible();
	await expect(inspectorPanel(page), "and no settings panel").toHaveCount(0);
	const box = (await bar.boundingBox())!;
	const viewport = page.viewportSize()!;
	expect(Math.abs(box.height - PEEK_HEIGHT)).toBeLessThanOrEqual(0.5);
	expect(Math.abs(box.y + box.height - viewport.height)).toBeLessThanOrEqual(1);
	expect(box.width).toBeGreaterThanOrEqual(viewport.width - 1);
	if (title) await expect(inspectorTitle(bar)).toHaveText(title);
	expect((await focusState(page)).inPanel, "focus stays put").toBe(false);
};

export const expectPanelOpen = async (
	page: Page,
	form: "sheet" | "side",
	title?: string | RegExp,
) => {
	const panel = page.locator(`[data-postkit-inspector=${form}]`);
	await expect(panel, `the ${form} opens`).toBeVisible();
	await expect(peekBar(page)).toHaveCount(0);
	if (title) await expect(inspectorTitle(panel)).toHaveText(title);
	await expect
		.poll(async () => (await focusState(page)).inPanel, {
			message: "focus moves into the panel",
		})
		.toBe(true);
	return panel;
};

export const expandBySecondClick = async (page: Page, target: Locator) => {
	await target.click();
	await settleFrames(page);
};

export const expectEscapeLadder = async (
	page: Page,
	form: "sheet" | "side",
) => {
	await page.keyboard.press("Escape");
	await settleFrames(page);
	await expect(inspectorPanel(page), "Esc closes the panel").toHaveCount(0);
	if (form === "sheet")
		await expect(peekBar(page), "the sheet collapses to the bar").toBeVisible();
	expect(await selectionKind(page), "the block stays selected").toBe("node");
	expect((await focusState(page)).inEditor, "focus is back in the text").toBe(
		true,
	);
};

export const expectRegionRoundTrip = async (page: Page) => {
	const start = await focusState(page);
	expect(start.inPanel, "the round trip starts in a field").toBe(true);
	await press(page, "region.previous");
	await settleFrames(page);
	expect((await focusState(page)).inEditor, "⇧⌃⌘J goes to the text").toBe(true);
	await expect(inspectorPanel(page), "the panel stays open").toBeVisible();
	await press(page, "region.next");
	await settleFrames(page);
	expect(await focusState(page), "⌃⌘J returns to the same field").toEqual(
		start,
	);
};

export const expectTabExit = async (page: Page) => {
	const panel = inspectorPanel(page);
	for (let step = 0; step < 40; step += 1) {
		if (!(await focusState(page)).inPanel) break;
		await page.keyboard.press("Tab");
	}
	await settleFrames(page);
	expect((await focusState(page)).inEditor, "Tab past the end").toBe(true);
	expect(await selectionKind(page), "lands on the block").toBe("node");
	await expect(panel, "and the panel stays open").toBeVisible();
};

export const expectOneToaster = async (page: Page) => {
	await expect(page.locator("[data-sonner-toast]").first()).toBeVisible();
	await expect(
		page.locator("[data-sonner-toaster]"),
		"one toaster",
	).toHaveCount(1);
};

export const expectToastsAboveSheet = async (page: Page) => {
	const sheet = page
		.locator("[data-postkit-inspector=sheet], [data-postkit-peek]")
		.first();
	const top = (await sheet.boundingBox())!.y;
	for (const toast of await page.locator("[data-sonner-toast]").all()) {
		const box = await toast.boundingBox();
		if (box)
			expect(
				box.y + box.height,
				"toasts sit above the sheet",
			).toBeLessThanOrEqual(top - 7.5);
	}
};

const FLOATING =
	"[data-sonner-toast], .postkit-status.is-visible, [role=toolbar], [data-slot=hover-card-content], [data-slot=tooltip-content]";

export const expectNothingOnSheet = async (page: Page) => {
	const overlaps = await page.evaluate((floating) => {
		const sheet = document.querySelector(
			"[data-postkit-inspector=sheet], [data-postkit-peek]",
		);
		if (!sheet) return ["no sheet or peek bar"];
		const controls = sheet.querySelectorAll(
			"button, input, textarea, [role=switch], [tabindex='0']",
		);
		const hit = (a: DOMRect, b: DOMRect) =>
			a.left < b.right &&
			b.left < a.right &&
			a.top < b.bottom &&
			b.top < a.bottom;
		const found: string[] = [];
		for (const surface of document.querySelectorAll(floating)) {
			if (sheet.contains(surface)) continue;
			const box = surface.getBoundingClientRect();
			if (!box.width || !box.height) continue;
			for (const control of controls)
				if (hit(box, control.getBoundingClientRect()))
					found.push(
						`${surface.className} over ${control.textContent?.trim()}`,
					);
		}
		return found;
	}, FLOATING);
	expect(overlaps, "no floating surface sits on a sheet control").toEqual([]);
};
