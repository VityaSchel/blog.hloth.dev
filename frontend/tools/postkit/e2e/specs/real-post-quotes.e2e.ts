import { expect, test, type Page } from "@playwright/test";
import {
	placeCaret,
	scrollThrough,
	settleFrames,
	snapshot,
	syncSelection,
	waitForSaved,
} from "../helpers/editor";
import {
	hoverBlockStart,
	readRealPost,
	realSlug,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import { countOf, handleOffset, markedText } from "../helpers/quote-inserts";
import { EDITOR_SURFACE, openRendered, PAGE_SURFACE } from "../helpers/parity";
import { lineBoxes, sweepLineBoxes } from "../helpers/parity-lines";
import {
	PIKE_TEXT,
	pikeShots,
	quoteLinesAt,
	quoteSweep,
} from "../helpers/parity-quote";
import { quarantineTest } from "../helpers/quarantine";

type Target = { label: string; container: string; child: number; mark: string };

test.use({ deviceScaleFactor: 2 });

const PIKE = `blockquote:has-text("${PIKE_TEXT}")`;

const blocks = (page: Page, css: string) =>
	page.locator(`.postkit-content ${css} > *`);

const quoteTargets = async (page: Page): Promise<Target[]> => {
	const total = await blocks(page, PIKE).count();
	const quotes = Array.from({ length: total }, (_, child) => ({
		label: `quote block ${child + 1}`,
		container: PIKE,
		child,
		mark: `Zq${String.fromCharCode(97 + child)}`,
	}));
	return [
		...quotes,
		{
			label: "footnote definition",
			container: "section.footnotes li[data-footnote]",
			child: 0,
			mark: "Zfd",
		},
	];
};

test.describe("real post · blockquotes", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · every block in a quote owns a handle and takes typing", async ({
		page,
	}) => {
		const matrix: string[] = [];
		const targets = await quoteTargets(page);
		expect(targets.length).toBeGreaterThanOrEqual(3);
		for (const target of targets) {
			const block = blocks(page, target.container).nth(target.child);
			await hoverBlockStart(page, block);
			const offset = await handleOffset(block);
			expect({
				label: target.label,
				near: Math.abs(offset ?? 999) <= 12,
			}).toEqual({ label: target.label, near: true });

			await placeCaret(page, block, { position: { x: 6, y: 8 } });
			await page.keyboard.type(target.mark);
			await settleFrames(page);
			await expect(block).toContainText(target.mark);
			await waitForSaved(page);
			const file = await readRealPost();
			expect({
				label: target.label,
				saved: file.includes(target.mark),
			}).toEqual({ label: target.label, saved: true });
			matrix.push(
				`${target.label} | handle=yes(+${offset}) | editable=yes | onDisk=yes`,
			);
		}
		console.log(`QUOTE MATRIX\n${matrix.join("\n")}`);
	});

	test("b · hard break and cite stay editable inline", async ({ page }) => {
		const breaks = await countOf(page, "hardBreak");
		const references = await countOf(page, "footnoteReference");
		const quote = page
			.locator(".postkit-content blockquote p", { hasText: "12312" })
			.first();
		await quote.scrollIntoViewIfNeeded();
		await placeCaret(page, quote, { position: { x: 6, y: 8 } });
		await page.keyboard.type("Zbr");
		await settleFrames(page);
		expect(await countOf(page, "hardBreak")).toBe(breaks);

		const cite = page.locator(".postkit-content blockquote cite").first();
		await cite.scrollIntoViewIfNeeded();
		const middle = (await cite.boundingBox())!;
		await placeCaret(page, cite, {
			position: { x: middle.width / 2, y: middle.height / 2 },
		});
		await page.keyboard.type("Z");
		await settleFrames(page);
		expect(await markedText(page, "cite")).toContain("Z");
		expect(await countOf(page, "footnoteReference")).toBe(references);
		await waitForSaved(page);
		const file = await readRealPost();
		expect(file).toContain("<cite>");
		expect(file).toContain("[^1]");
		expect(file).toContain("Zbr");
	});

	test("c · the Rob Pike quote breaks its lines like the page", async ({
		page,
		context,
	}) => {
		quarantineTest(page, "firefox-footnote-break");
		test.setTimeout(300_000);
		await expect(page.locator(PIKE)).toContainText(PIKE_TEXT);
		const reader = await openRendered(context, realSlug);
		const { natural, orphans, residual } = await quoteSweep(page, reader);
		await reader.close();
		await quoteLinesAt(page, null);
		expect({ natural, orphans, residual }).toEqual({
			natural: [],
			orphans: [],
			residual: [],
		});

		const first = page.locator(`.postkit-content ${PIKE} > p`).first();
		await first.scrollIntoViewIfNeeded();
		const reference = (await first.locator("sup").boundingBox())!;
		await page.mouse.click(
			reference.x + reference.width + 24,
			reference.y + reference.height / 2,
		);
		await syncSelection(page);
		const end = await first.evaluate((paragraph) => {
			const view = window.__postkit!.view;
			const at = view.posAtDOM(paragraph, 0);
			return at + view.state.doc.resolve(at).parent.content.size;
		});
		expect((await snapshot(page)).selection.from).toBe(end);
		await page.keyboard.type("Zq");
		await expect(first).toContainText(/2\s*Zq/);
		expect(await first.locator("sup").count()).toBe(1);
	});
});

for (const colorScheme of ["light", "dark"] as const)
	test(`c · every block breaks its lines like the page from 320 to 1600px · ${colorScheme}`, async ({
		page,
		context,
	}, testInfo) => {
		quarantineTest(page, "firefox-footnote-break");
		test.setTimeout(600_000);
		await writeRealPost();
		await page.emulateMedia({ colorScheme });
		await openRealPost(page);
		await scrollThrough(page);
		const reader = await openRendered(context, realSlug, { colorScheme });
		const editor = await lineBoxes(page, EDITOR_SURFACE);
		expect(editor.length).toBeGreaterThan(60);
		const mismatches = await sweepLineBoxes(page, reader, {
			editor: EDITOR_SURFACE,
			page: PAGE_SURFACE,
		});
		const quote = await pikeShots(page, reader, testInfo, colorScheme);
		await reader.close();
		expect({ quote, mismatches }).toEqual({ quote: [], mismatches: [] });
	});
