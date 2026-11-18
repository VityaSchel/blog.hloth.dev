import { expect, type Locator, type Page } from "@playwright/test";
import { scrollThrough, syncSelection, waitForRenders } from "./editor";
import { diffShapes, EDITOR_SURFACE, PAGE_SURFACE, shapes } from "./parity";
import { robPikeIndex, withoutQuoteMark } from "./footnote-break";
import { openRealPost, realSource, writeRealPost } from "./real-post";
import { TURN_TEXT } from "./turn-matrix";
import { slashPick } from "./palette-scroll";

export const QUOTE_INTRO = "Zquoted intro";
export const QUOTED_LINES = [
	"> ### Quoted heading",
	"> 1. quoted item",
	"> <Image",
	"> <Callout",
	"### quoted callout",
];

const newQuote = (page: Page) =>
	page.locator(".postkit-content blockquote", { hasText: QUOTE_INTRO }).first();

const caretAtEnd = async (page: Page, block: Locator) => {
	await block.scrollIntoViewIfNeeded();
	const box = (await block.boundingBox())!;
	await page.mouse.click(box.x + box.width - 2, box.y + box.height - 6);
	await syncSelection(page);
	await page.keyboard.press("End");
	await syncSelection(page);
};

const QUOTE_SOURCE = [
	`> ${QUOTE_INTRO}`,
	">",
	"> <Callout>",
	"> \tquoted callout",
	"> </Callout>",
	">",
	'> <Image src={imga47d9fb73} alt="" />',
].join("\n");

export const seedQuote = async (page: Page) => {
	const source = await realSource();
	expect(source.split(TURN_TEXT)).toHaveLength(2);
	await writeRealPost(
		source.replace(`${TURN_TEXT}\n`, `${TURN_TEXT}\n\n${QUOTE_SOURCE}\n`),
	);
	await openRealPost(page);
	const quote = newQuote(page);
	await expect(quote).toHaveCount(1);
	await expect(quote.locator("figure")).toHaveCount(1);
	await caretAtEnd(page, quote.locator("p", { hasText: QUOTE_INTRO }).first());
	await page.keyboard.press("Enter");
	await slashPick(page, "Heading 2");
	await page.keyboard.type("Quoted heading");
	await expect(quote.locator("h2", { hasText: "Quoted heading" })).toHaveCount(
		1,
	);
	await page.keyboard.press("Enter");
	await slashPick(page, "Bulleted list");
	await page.keyboard.type("quoted item");
	await expect(
		quote.locator("ul > li", { hasText: "quoted item" }),
	).toHaveCount(1);
	await waitForRenders(page);
	return quote;
};

export const quoteParts = (quote: Locator) =>
	quote.evaluate((element) => {
		const texts = (css: string) =>
			Array.from(element.querySelectorAll(css)).map((node) => {
				const copy = node.cloneNode(true) as Element;
				copy
					.querySelectorAll('a[href^="#"], .postkit-code-chip')
					.forEach((anchor) => anchor.remove());
				return (copy.textContent ?? "").trim();
			});
		return {
			headings: texts("h3"),
			items: texts("ol > li"),
			figures: element.querySelectorAll("figure").length,
			callout: texts("div").some((text) => text === "quoted callout"),
			paragraphsInItems: element.querySelectorAll("li > p").length,
			code: element.querySelectorAll("pre").length,
		};
	});

export const handleOffset = (block: Locator) =>
	block.evaluate((element) => {
		const handle = document.querySelector("[data-postkit-handle]");
		if (!handle) return null;
		const range = document.createRange();
		range.selectNodeContents(element);
		const line = range.getClientRects()[0] ?? element.getBoundingClientRect();
		const box = handle.getBoundingClientRect();
		return Math.round(box.top + box.height / 2 - (line.top + line.height / 2));
	});

export const markedText = (page: Page, name: string) =>
	page.evaluate((component) => {
		let found = "";
		window.__postkit!.view.state.doc.descendants((node) => {
			if (
				node.isText &&
				node.marks.some(
					(mark) => mark.type.name === "jsx" && mark.attrs.name === component,
				)
			)
				found += node.text ?? "";
			return true;
		});
		return found;
	}, name);

export const countOf = (page: Page, type: string) =>
	page.evaluate((name) => {
		let total = 0;
		window.__postkit!.view.state.doc.descendants((node) => {
			if (node.type.name === name) total += 1;
			return true;
		});
		return total;
	}, type);

const QUOTES = ":scope > blockquote";

const pageQuotes = async (reader: Page, attempts = 3) => {
	for (let attempt = 1; ; attempt += 1)
		try {
			return await shapes(reader, { ...PAGE_SURFACE, items: QUOTES });
		} catch (error) {
			if (attempt >= attempts) throw error;
			await reader.waitForLoadState("load");
		}
};

export const quoteMismatches = async (page: Page, reader: Page) => {
	await scrollThrough(page);
	const editor = await shapes(page, { ...EDITOR_SURFACE, items: QUOTES });
	const rendered = await pageQuotes(reader);
	return {
		quotes: [editor.length, rendered.length],
		diff: withoutQuoteMark(diffShapes(editor, rendered), robPikeIndex(editor)),
	};
};
