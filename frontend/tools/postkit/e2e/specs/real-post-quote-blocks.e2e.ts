import { expect, test } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	insertIntoQuote,
	QUOTE_INTRO,
	quoteMismatches,
	QUOTED_LINES,
	quoteParts,
} from "../helpers/quote-inserts";
import { hasText, renderedPost } from "../helpers/rendered";
import { checkedStyle, turnInto } from "../helpers/turn-into";
import { quarantineTest } from "../helpers/quarantine";

test.describe("real post · blockquotes", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("c · palette headings, lists, images and callouts live in a quote like on the page", async ({
		page,
	}) => {
		quarantineTest(page, "firefox-footnote-break");
		quarantineTest(page, "palette-quote-components");
		test.setTimeout(240_000);
		const quote = await insertIntoQuote(page);
		const heading = quote.locator("h2", { hasText: "Quoted heading" });
		await turnInto(page, heading, "Heading 3");
		const quotedHeading = quote.locator("h3", { hasText: "Quoted heading" });
		expect(await checkedStyle(page, quotedHeading)).toBe("Heading 3");
		await turnInto(
			page,
			quote.locator("li", { hasText: "quoted item" }),
			"Numbered list",
		);
		const item = quote.locator("ol > li", { hasText: "quoted item" });
		expect(await checkedStyle(page, item)).toBe("Numbered list");
		const calloutText = quote.locator(".postkit-component p", {
			hasText: "quoted callout",
		});
		await turnInto(page, calloutText, "Heading 3");
		const calloutHeading = quote.locator(".postkit-component h3", {
			hasText: "quoted callout",
		});
		expect(await checkedStyle(page, calloutHeading)).toBe("Heading 3");
		const inEditor = await quoteParts(quote);
		expect(inEditor).toMatchObject({
			headings: ["Quoted heading", "quoted callout"],
			items: ["quoted item"],
			figures: 1,
			paragraphsInItems: 0,
			code: 0,
		});
		await waitForSaved(page);
		const file = await readRealPost();
		for (const line of QUOTED_LINES)
			expect({ line, saved: file.includes(line) }).toEqual({
				line,
				saved: true,
			});
		expect(file).not.toMatch(/^>\n>\n/m);

		await turnInto(page, calloutHeading, "Code block");
		const calloutCode = quote.locator(".postkit-component pre", {
			hasText: "quoted callout",
		});
		await expect(calloutCode).toHaveCount(1);
		expect(await checkedStyle(page, calloutCode)).toBe("Code block");
		await waitForSaved(page);
		await expect
			.poll(readRealPost)
			.toMatch(/^>\s+```\n>\s+quoted callout\n>\s+```$/m);
		const reader = await renderedPost(
			page,
			hasText("quoted callout", "blockquote pre"),
		);
		const rendered = reader
			.locator("article blockquote", { hasText: QUOTE_INTRO })
			.first();
		expect(await quoteParts(rendered)).toEqual(await quoteParts(quote));
		const { quotes, diff } = await quoteMismatches(page, reader);
		expect({ diff, same: quotes[0] === quotes[1] }).toEqual({
			diff: [],
			same: true,
		});
		expect(quotes[0]).toBeGreaterThanOrEqual(3);
		await reader.close();

		await turnInto(page, calloutCode, "Paragraph");
		const calloutParagraph = quote.locator(".postkit-component p", {
			hasText: "quoted callout",
		});
		expect(await checkedStyle(page, calloutParagraph)).toBe("Paragraph");
		await turnInto(page, quotedHeading, "Quote");
		const liftedHeading = page.locator(".postkit-content > h3", {
			hasText: "Quoted heading",
		});
		expect(await checkedStyle(page, liftedHeading)).toBe("Heading 3");
		await turnInto(
			page,
			page.locator(".postkit-content blockquote ol > li", {
				hasText: "quoted item",
			}),
			"Quote",
		);
		const liftedItem = page.locator(".postkit-content > ol > li", {
			hasText: "quoted item",
		});
		expect(await checkedStyle(page, liftedItem)).toBe("Numbered list");

		const intro = page.locator(".postkit-content blockquote > p", {
			hasText: QUOTE_INTRO,
		});
		expect(await checkedStyle(page, intro)).toBe("Quote");
		await turnInto(page, intro, "Heading 2");
		const lifted = page.locator(".postkit-content > h2", {
			hasText: QUOTE_INTRO,
		});
		expect(await checkedStyle(page, lifted)).toBe("Heading 2");
		await waitForSaved(page);
		await expect
			.poll(readRealPost)
			.toMatch(
				new RegExp(
					`^## ${QUOTE_INTRO}\\n\\n### Quoted heading\\n\\n> <Callout>\\n>\\s+quoted callout\\n> </Callout>\\n\\n1\\. quoted item\\n\\n(import .*\\n\\n)?> <Image`,
					"m",
				),
			);
		const after = await renderedPost(
			page,
			async (article) =>
				(await article
					.locator(":scope h3", { hasText: "Quoted heading" })
					.count()) > 0 &&
				(await article
					.locator("blockquote h3", { hasText: "Quoted heading" })
					.count()) === 0,
		);
		expect((await quoteMismatches(page, after)).diff).toEqual([]);
		await after.close();
	});
});
