import { expect, type Page } from "@playwright/test";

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
		const controls = Array.from(
			sheet.querySelectorAll(
				"button, input, textarea, [role=switch], [tabindex='0']",
			),
		);
		const hit = (a: DOMRect, b: DOMRect) =>
			a.left < b.right &&
			b.left < a.right &&
			a.top < b.bottom &&
			b.top < a.bottom;
		const found: string[] = [];
		for (const surface of Array.from(document.querySelectorAll(floating))) {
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
