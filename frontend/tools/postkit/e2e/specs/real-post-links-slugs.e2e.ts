import { expect, test } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	realSlug,
	realSource,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import { openRendered, PAGE_SURFACE } from "../helpers/parity";
import {
	headingIds,
	openLink,
	pickerSlugs,
	pageHeadingIds,
} from "../helpers/links";

const ANCHOR = "Most <mark>salamanders</mark>";
const EXTRA = [
	"## Footnote ref[^2]",
	"## Inline `code` heading",
	"## Linked [heading](https://example.com) text",
	"## Headings",
	"## Mixed **bold** and _em_",
];

const withHeadings = async () => {
	const source = await realSource();
	const at = source.lastIndexOf(ANCHOR);
	return `${source.slice(0, at)}${EXTRA.join("\n\n")}\n\n${source.slice(at)}`;
};

test.describe("real post · section slugs", () => {
	test.beforeEach(async ({ page }) => {
		await writeRealPost(await withHeadings());
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("b · every picker slug and editor id equals the page heading id", async ({
		page,
		context,
	}) => {
		const pageIds = await pageHeadingIds(context);
		expect(pageIds).toContain("footnote-ref1");
		expect(pageIds).toContain("headings-1");
		expect(await headingIds(page, ".postkit-content")).toEqual(pageIds);
		const dialog = await openLink(page);
		expect(await pickerSlugs(dialog)).toEqual(pageIds);

		const input = dialog.getByRole("textbox", { name: "Link URL" });
		await input.fill("#footnote");
		await dialog.locator('[role="option"][data-value="footnote-ref1"]').click();
		await expect(dialog).toHaveCount(0);
		await waitForSaved(page);
		expect(await readRealPost()).toContain("](#footnote-ref1)");

		const saved = await openRendered(context, realSlug);
		const resolved = await saved.evaluate(
			(root) => ({
				anchor: document.querySelectorAll(
					`${root} a[href="#footnote-ref1"]:not([aria-label="Link to heading"])`,
				).length,
				target: document.getElementById("footnote-ref1")?.tagName ?? null,
			}),
			PAGE_SURFACE.root,
		);
		await saved.close();
		expect(resolved).toEqual({ anchor: 1, target: "H2" });
	});
});
