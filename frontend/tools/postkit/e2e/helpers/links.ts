import {
	expect,
	type BrowserContext,
	type Locator,
	type Page,
} from "@playwright/test";
import { caretToLineEdge, placeCaret, syncSelection, toolbar } from "./editor";
import { openRendered, PAGE_SURFACE } from "./parity";
import { realSlug } from "./real-post";
import { anchorParagraph } from "./real-openers";
import { openToolbarMenu } from "./surfaces";

export const HEADINGS = ":is(h1, h2, h3, h4, h5, h6)";

export const headingIds = (page: Page, root: string) =>
	page.evaluate(
		({ root, css }) =>
			Array.from(document.querySelectorAll(`${root} ${css}[id]`))
				.filter((heading) => !heading.closest("section.footnotes"))
				.map((heading) => heading.id),
		{ root, css: HEADINGS },
	);

export const openLink = async (page: Page) => {
	const target = anchorParagraph(page);
	await target.scrollIntoViewIfNeeded();
	await placeCaret(page, target, { position: { x: 2, y: 8 } });
	await caretToLineEdge(page, "start");
	for (let step = 0; step < 6; step += 1)
		await page.keyboard.press("Shift+ArrowRight");
	await syncSelection(page);
	await expect(toolbar(page)).toBeVisible();
	return openToolbarMenu(page, "Link", "dialog");
};

export const pageHeadingIds = async (context: BrowserContext) => {
	const reader = await openRendered(context, realSlug);
	const ids = await headingIds(reader, PAGE_SURFACE.root);
	await reader.close();
	return ids;
};

export const pickerSlugs = (dialog: Locator) =>
	dialog
		.getByRole("option")
		.evaluateAll((options) =>
			options.map((option) => option.getAttribute("data-value") ?? ""),
		);
