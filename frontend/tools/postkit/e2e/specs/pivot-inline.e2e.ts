import { expect, test } from "@playwright/test";
import {
	openEditor,
	resetFixture,
	selectText,
	waitForRenders,
} from "../helpers/editor";
import { fox, openToolbarMenu } from "../helpers/surfaces";

test.describe("pivot · inline styles", () => {
	test.beforeEach(async ({ page }) => {
		await openEditor(page);
		await waitForRenders(page);
	});

	test.afterEach(async ({ page }) => {
		await resetFixture(page);
	});

	test("f · the inline style previews carry the site's code, mark and kbd styling", async ({
		page,
	}) => {
		await selectText(page, fox(page));
		const menu = await openToolbarMenu(page, "Inline style");
		const preview = await menu.evaluate((element) => {
			const of = (tag: string) => getComputedStyle(element.querySelector(tag)!);
			const code = of("code");
			const kbd = of("kbd:not([data-slot])");
			return {
				codePadding: code.padding,
				codeMono:
					code.fontFamily !== getComputedStyle(document.body).fontFamily,
				markBackground: of("mark").backgroundColor,
				kbdPadding: kbd.padding,
				kbdFontSize: kbd.fontSize,
				kbdBorder: kbd.borderTopWidth,
				kbdRadius: kbd.borderRadius,
			};
		});
		expect(preview.codeMono).toBe(true);
		expect(preview.codePadding).toBe("1px 4px");
		expect(preview.markBackground).not.toBe("rgba(0, 0, 0, 0)");
		expect(preview.kbdPadding).toBe("4px");
		expect(preview.kbdFontSize).toBe("11px");
		expect(preview.kbdBorder).toBe("1px");
		expect(preview.kbdRadius).toBe("6px");
	});
});
