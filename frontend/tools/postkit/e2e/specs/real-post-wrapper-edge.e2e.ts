import { expect, test, type Locator, type Page } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	count,
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import { handleTarget, listWith } from "../helpers/handles";
import { edgeAction, hoverBeside, markerInk } from "../helpers/marker-ink";
import { hasText, renderedLists, renderedPost } from "../helpers/rendered";
import { PIKE_TEXT } from "../helpers/parity-quote";
import { PAGE_SURFACE } from "../helpers/parity";

const BULLETS = "```\n\n- Another item\n- And another item\n";
const NUMBERED = "```\n\n1. Another item\n2. And another item\n";
const OTHER = "```\n\n1) Another item\n2) And another item\n";
const TWICE = `${NUMBERED}\n${OTHER.slice(5)}`;
const QUOTE =
	"> Don't communicate by sharing memory, share memory by communicating.[^3]\n>\n> — <cite>Rob Pike</cite>[^1]\n";
const HEADING = "#### Output\n\n";

const lists = (page: Page) => listWith(page, "And another item");
const quotes = (page: Page) =>
	page.locator(".postkit-content blockquote", {
		hasText: PIKE_TEXT,
	});

const listEdge = (list: Locator) => async () => {
	const ink = await markerInk(list.page(), list);
	return { x: ink.x - 8, y: ink.y };
};

const quoteEdge = (quote: Locator) => async () => {
	await quote.scrollIntoViewIfNeeded();
	const box = (await quote.boundingBox())!;
	return { x: box.x + 6, y: box.y + 12 };
};

const renderedQuotes = async (page: Page) => {
	const reader = await renderedPost(page, hasText("Rob Pike", "blockquote"));
	const total = await reader
		.locator(`${PAGE_SURFACE.root} > blockquote`, {
			hasText: PIKE_TEXT,
		})
		.count();
	await reader.close();
	return total;
};

const settled = async (page: Page) => {
	await waitForSaved(page);
	return readRealPost();
};

test.describe("real post · list and quote edges", () => {
	test.describe.configure({ timeout: 120_000 });

	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("g · the list edge targets the whole list and its menu acts on all of it", async ({
		page,
	}) => {
		const before = await readRealPost();
		const numbered = before.replace(BULLETS, NUMBERED);
		const whole = await hoverBeside(page, await listEdge(lists(page))());
		await lists(page)
			.locator(":scope > li")
			.first()
			.hover({ position: { x: 12, y: 6 } });
		const item = await handleTarget(page);
		expect([item?.type, whole?.type]).toEqual(["listItem", "list"]);
		expect(Math.abs(whole!.center - item!.center)).toBeLessThanOrEqual(1);
		await hoverBeside(page, await listEdge(lists(page))());
		await page.getByRole("button", { name: "Block actions" }).click();
		await page.getByRole("menuitem", { name: "Turn into" }).hover();
		await page.getByRole("menuitemradio", { name: "Numbered list" }).click();
		await expect.poll(() => settled(page), { timeout: 10_000 }).toBe(numbered);
		const act = (action: string) =>
			edgeAction(page, listEdge(lists(page).first()), "list", action);
		await act("Duplicate");
		expect(await settled(page)).toBe(numbered.replace(NUMBERED, TWICE));
		expect(await renderedLists(page, "And another item")).toEqual([
			"OL:2:tight",
			"OL:2:tight",
		]);
		await act("Move up");
		const moved = await settled(page);
		expect(moved).toContain("- List item\n\n1. Another item\n");
		expect(moved.match(/^1[.)] Another item$/gm)).toHaveLength(2);
		await act("Delete");
		const left = await settled(page);
		expect([numbered, numbered.replace(NUMBERED, OTHER)]).toContain(left);
	});

	test("f · the quote edge menu duplicates, moves and deletes the whole quote on disk", async ({
		page,
	}) => {
		const before = await readRealPost();
		expect(count(before, QUOTE)).toBe(1);
		const act = (action: string) =>
			edgeAction(page, quoteEdge(quotes(page).first()), "blockquote", action);
		await act("Duplicate");
		expect(count(await settled(page), QUOTE)).toBe(2);
		expect(await renderedQuotes(page)).toBe(2);
		await act("Move up");
		const up = await settled(page);
		expect(up).toContain(`${QUOTE}\n${HEADING}${QUOTE}`);
		await act("Move down");
		const down = await settled(page);
		expect(count(down, QUOTE)).toBe(2);
		expect(down).not.toContain(`${QUOTE}\n${HEADING}`);
		expect(down).toContain(`${HEADING}${QUOTE}`);
		await act("Delete");
		const left = await settled(page);
		expect(left.replace(`${QUOTE}\n`, "")).toBe(
			before.replace(`${QUOTE}\n`, ""),
		);
		expect(left).toContain(`${HEADING}${QUOTE}`);
		expect(await renderedQuotes(page)).toBe(1);
	});
});
