import { expect, test, type Page } from "@playwright/test";
import { scrollThrough } from "../helpers/editor";
import { realSlug, openRealPost } from "../helpers/real-post";
import { EDITOR_SURFACE, openRendered, PAGE_SURFACE } from "../helpers/parity";

const COUNTED = [
	"h1, h2, h3, h4, h5, h6",
	"table",
	"section.footnotes li",
	"a[data-footnote-backref]",
	"blockquote",
	"pre",
	"ul, ol",
];

const structure = (page: Page, root: string) =>
	page.evaluate(
		({ root, counted }) => {
			const scope = document.querySelector(root)!;
			return {
				counts: Object.fromEntries(
					counted.map((css) => [css, scope.querySelectorAll(css).length]),
				),
				headings: Array.from(
					scope.querySelectorAll("h1, h2, h3, h4, h5, h6"),
				).map((heading) => `${heading.tagName}#${heading.id}`),
			};
		},
		{ root, counted: COUNTED },
	);

test.describe("real post · whole-post structure", () => {
	test("j · the editor holds the same blocks and heading ids as the page", async ({
		page,
		context,
	}) => {
		await openRealPost(page);
		await scrollThrough(page);
		const editor = await structure(page, EDITOR_SURFACE.root);
		const rendered = await openRendered(context, realSlug);
		const onPage = await structure(rendered, PAGE_SURFACE.root);
		await rendered.close();
		expect(editor).toEqual(onPage);
	});
});
