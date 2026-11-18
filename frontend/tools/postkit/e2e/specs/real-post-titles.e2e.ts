import { expect, test, type Page } from "@playwright/test";
import { settleFrames } from "../helpers/editor";
import { resetRealPost } from "../helpers/real-post";
import { REAL_SURFACES, closeSurface } from "../helpers/real-surfaces";
import { openOpaquePost } from "../helpers/real-openers";

const titled = (page: Page) =>
	page.evaluate(() =>
		Array.from(document.body.querySelectorAll("[title]"))
			.filter((element) => !element.closest(".postkit-content"))
			.map(
				(element) =>
					`${element.tagName.toLowerCase()}[title="${element.getAttribute("title")}"]${element.closest("[data-slot], [data-postkit-handle], .postkit-frame, [role=dialog], [role=menu], [role=listbox], [role=toolbar]") ? " (chrome)" : ""}`,
			),
	);

test.describe("real post · no chrome control carries a title attribute", () => {
	test.beforeEach(({ page }) => openOpaquePost(page));

	test.afterEach(({ page }) => resetRealPost(page));

	test("d · every opened surface uses tooltips, never title attributes", async ({
		page,
	}) => {
		test.setTimeout(180_000);
		const baseline = await titled(page);
		expect(baseline.filter((entry) => entry.endsWith("(chrome)"))).toEqual([]);
		for (const surface of REAL_SURFACES) {
			const opened = await surface.open(page);
			await settleFrames(page);
			expect({
				surface: surface.name,
				inside: await opened.locator("[title]").count(),
				outside: (await titled(page)).filter(
					(entry) => !baseline.includes(entry),
				),
			}).toEqual({ surface: surface.name, inside: 0, outside: [] });
			await closeSurface(page, surface, opened);
		}
	});
});
