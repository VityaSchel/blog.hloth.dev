import { expect, test, type Locator, type Page } from "@playwright/test";
import {
	caretToLineEnd,
	openEditor,
	settleFrames,
	snapshot,
	syncSelection,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import {
	readRealPost,
	realSlug,
	realSource,
	resetRealPost,
	TEXT_BLOCK,
	writeRealPost,
} from "../helpers/real-post";
import { wordPoint } from "../helpers/components";

const MIXED_CALLOUT = '<Callout icon="shock">_one_ echo *two*</Callout>';
const ESCAPES = "snake_case and 2*3 hotel";
const MIXED = "_uno_ mixed *dos* **tres** __cuatro__";
const EXTRA = `\n${MIXED_CALLOUT}\n\n${ESCAPES}\n\n${MIXED}\n`;
const GPL = '<Callout icon="gpl">**CHANGE MIT!!!**</Callout>';

const EDITS = [
	{
		label: "mixed markers in a one-line callout",
		word: "echo",
		line: MIXED_CALLOUT,
	},
	{ label: "unescaped _ and * in a paragraph", word: "hotel", line: ESCAPES },
	{ label: "mixed markers in a paragraph", word: "mixed", line: MIXED },
	{
		label: "the gpl callout inside a paragraph",
		word: "CHANGE MIT",
		line: GPL,
	},
];

const BLOCK = `.postkit-content :is(${TEXT_BLOCK}, .postkit-paragraph-fragment)`;

const content = (page: Page, text: string) =>
	page.locator(BLOCK, { hasText: text }).last();

const edgeOf = (target: Locator, word: string, atEnd = false) =>
	target.evaluate(
		(element, [needle, end]) => {
			const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				const found = (node as Text).data.indexOf(needle);
				if (found < 0) continue;
				const index = end ? found + needle.length - 1 : found;
				const range = document.createRange();
				range.setStart(node, index);
				range.setEnd(node, index + 1);
				const rect = range.getBoundingClientRect();
				const x = end ? rect.right - 1 : rect.left + 1;
				return { x, y: rect.top + rect.height / 2 };
			}
			return null;
		},
		[word, atEnd] as const,
	);

const gplRoot = (page: Page) =>
	page
		.locator('.postkit-content [data-component="Callout"]', {
			hasText: "CHANGE MIT",
		})
		.last();

const changedLines = (before: string, after: string) => {
	const a = before.split("\n");
	const b = after.split("\n");
	return b.length === a.length
		? b.filter((line, index) => line !== a[index])
		: b;
};

const undoRestores = async (page: Page, hash: string, file: string) => {
	await page.keyboard.press("ControlOrMeta+z");
	await settleFrames(page);
	expect((await snapshot(page)).hash).toBe(hash);
	await waitForSaved(page);
	await expect.poll(() => readRealPost(), { timeout: 10_000 }).toBe(file);
};

test.describe("real post · source markers and inline block components", () => {
	test.beforeEach(async ({ page }) => {
		await writeRealPost(`${await realSource()}${EXTRA}`);
		await openEditor(page, realSlug);
		await expect(page.locator(".postkit-content")).toContainText(ESCAPES);
		await waitForRenders(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	for (const { label, word, line } of EDITS)
		test(`a · a text edit keeps ${label} byte-for-byte`, async ({ page }) => {
			const before = await readRealPost();
			expect(before).toContain(line);
			const hash = (await snapshot(page)).hash;
			const block = content(page, word);
			await block.scrollIntoViewIfNeeded();
			await waitForRenders(page);
			await settleFrames(page);
			const point = await wordPoint(block, word);
			await page.mouse.click(point!.x, point!.y);
			await syncSelection(page);
			await page.keyboard.type("Z");
			await waitForSaved(page);
			await expect
				.poll(() => readRealPost(), { timeout: 10_000 })
				.not.toBe(before);
			const written = await readRealPost();
			const changed = changedLines(before, written);
			expect(changed).toHaveLength(1);
			const original = before.split("\n").find((text) => text.includes(line))!;
			const at = [...changed[0]].findIndex(
				(char, index) => char !== original[index],
			);
			expect(changed[0]).toBe(`${original.slice(0, at)}Z${original.slice(at)}`);
			await undoRestores(page, hash, before);
		});

	test("b · Enter at the start of the gpl callout never splits its paragraph", async ({
		page,
	}) => {
		const before = await readRealPost();
		const hash = (await snapshot(page)).hash;
		await gplRoot(page).scrollIntoViewIfNeeded();
		const paragraphs = () =>
			page
				.locator(
					'.postkit-content [data-component="Callout"]:has(p:has-text("Thrtant")) [data-postkit-slot] > :is(p, .postkit-paragraph-fragment)',
				)
				.count();
		const count = await paragraphs();
		const point = await edgeOf(gplRoot(page), "CHANGE");
		await page.mouse.click(point!.x, point!.y);
		await settleFrames(page);
		expect(
			await page.evaluate(
				() => window.getSelection()?.anchorNode?.textContent ?? "",
			),
		).toMatch(/^CHANGE/);
		await page.keyboard.press("Enter");
		await page.keyboard.type("new");
		await settleFrames(page);
		expect(await paragraphs()).toBe(count);
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost(), { timeout: 10_000 })
			.toBe(
				before.replace(
					GPL,
					'<Callout icon="gpl">**newCHANGE MIT!!!**</Callout>',
				),
			);
		await undoRestores(page, hash, before);
	});

	for (const via of ["click", "line end"] as const)
		test(`c · typing at the end of the gpl callout after a ${via} stays inside it`, async ({
			page,
		}) => {
			const before = await readRealPost();
			const hash = (await snapshot(page)).hash;
			await gplRoot(page).scrollIntoViewIfNeeded();
			const point = await edgeOf(gplRoot(page), "MIT!!!", via === "click");
			await page.mouse.click(point!.x, point!.y);
			await syncSelection(page);
			if (via === "line end") await caretToLineEnd(page);
			await page.keyboard.type("yz");
			await settleFrames(page);
			await waitForSaved(page);
			await expect
				.poll(() => readRealPost(), { timeout: 10_000 })
				.toBe(
					before.replace(
						GPL,
						'<Callout icon="gpl">**CHANGE MIT!!!yz**</Callout>',
					),
				);
			await undoRestores(page, hash, before);
		});
});
