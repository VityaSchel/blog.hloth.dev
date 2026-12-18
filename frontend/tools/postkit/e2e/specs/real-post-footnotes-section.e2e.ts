import { expect, test } from "@playwright/test";
import { gotoPage } from "../helpers/page-source";
import { blockHandle, settleFrames, waitForSaved } from "../helpers/editor";
import {
	caretAtParagraphEnd,
	hoverText,
	readRealPost,
	realSlug,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	DEFINITION,
	caretNode,
	definition,
	insertFootnoteAfter,
	reference,
	sectionShape,
	sectionSignature,
	FOOTNOTE_ANCHOR,
} from "../helpers/footnotes";
import { quiesce } from "../helpers/settle";

const END = "November 18, 2015.";

const lineOf = (source: string, needle: string) =>
	source.split("\n").findIndex((line) => line.startsWith(needle));

test.describe("real post · footnotes section", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("c1 · every definition renders at the end in the site's footnotes section, numbered like the page", async ({
		page,
	}) => {
		const editor = await sectionShape(page, ".postkit-content");
		expect(editor.last).toBe(true);
		expect(editor.heading).toBe("Footnotes");
		expect(editor.items.map((item) => item.id)).toEqual([
			"user-content-fn-2",
			"user-content-fn-3",
			"user-content-fn-1",
		]);
		expect(editor.references).toEqual([
			{ text: "1", href: "#user-content-fn-2" },
			{ text: "2", href: "#user-content-fn-3" },
			{ text: "3", href: "#user-content-fn-1" },
		]);
		const signature = await sectionSignature(page, ".postkit-content");
		const links = JSON.stringify(signature).match(/data-footnote-backref=/g);
		expect(links).toHaveLength(3);
		await gotoPage(page, realSlug);
		const rendered = await sectionShape(page, ".article-content");
		expect(rendered).toEqual(editor);
		expect(await sectionSignature(page, ".article-content")).toEqual(signature);
	});

	test("a1 · a definition takes text, never opens the slash menu, and Enter adds a paragraph to it", async ({
		page,
	}) => {
		const beforeFile = await readRealPost();
		const line = lineOf(beforeFile, "[^1]:");
		await caretAtParagraphEnd(page, END);
		expect(await caretNode(page)).toMatchObject({
			type: "footnoteDefinition",
			identifier: "1",
		});
		await page.keyboard.type("/");
		await quiesce(page);
		await expect(page.getByRole("dialog", { name: "Insert" })).toHaveCount(0);
		await page.keyboard.press("Backspace");
		await page.keyboard.type(" Edited.");
		await expect(definition(page, "1")).toContainText("2015. Edited.");
		await waitForSaved(page);
		const edited = beforeFile.replace(
			`[^1]: ${DEFINITION}`,
			`[^1]: ${DEFINITION} Edited.`,
		);
		await expect.poll(() => readRealPost()).toBe(edited);
		expect(lineOf(edited, "[^1]:")).toBe(line);

		await page.keyboard.press("Enter");
		await page.keyboard.type("More.");
		expect(await caretNode(page)).toEqual({
			type: "footnoteDefinition",
			identifier: "1",
			paragraphs: 2,
		});
		await expect(definition(page, "1").locator("p")).toHaveCount(2);
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost())
			.toBe(
				edited.replace(
					`${DEFINITION} Edited.`,
					`${DEFINITION} Edited.\n\n    More.`,
				),
			);
		await gotoPage(page, realSlug);
		await expect(page.locator("li#user-content-fn-1 > p")).toHaveCount(2);
	});

	test("c2 · a new footnote appends its definition to the file, renumbers like the page, and the mid-file one stays", async ({
		page,
	}) => {
		const beforeFile = await readRealPost();
		await insertFootnoteAfter(page, FOOTNOTE_ANCHOR);
		await page.keyboard.type("Fourth.");
		await expect(definition(page, "4")).toContainText("Fourth.");
		await waitForSaved(page);
		const expected = `${beforeFile.replace(FOOTNOTE_ANCHOR, `${FOOTNOTE_ANCHOR}[^4]`)}\n[^4]: Fourth.\n`;
		await expect.poll(() => readRealPost()).toBe(expected);
		const written = await readRealPost();
		expect(lineOf(written, "[^1]:")).toBe(lineOf(beforeFile, "[^1]:"));
		const editor = await sectionShape(page, ".postkit-content");
		expect(editor.items.map((item) => item.id)).toEqual([
			"user-content-fn-2",
			"user-content-fn-4",
			"user-content-fn-3",
			"user-content-fn-1",
		]);
		expect(editor.references.map((entry) => entry.text)).toEqual([
			"1",
			"2",
			"3",
			"4",
		]);
		await expect(reference(page, "1")).toHaveText("4");
		const signature = await sectionSignature(page, ".postkit-content");
		await expect
			.poll(
				async () => {
					await gotoPage(page, realSlug);
					return sectionShape(page, ".article-content");
				},
				{ timeout: 30_000 },
			)
			.toEqual(editor);
		expect(await sectionSignature(page, ".article-content")).toEqual(signature);
	});

	test("a2 · a definition's handle offers no Turn into, Move, Duplicate, Delete or insert, and does not drag", async ({
		page,
	}) => {
		await hoverText(page, END, "section.footnotes li p");
		const handle = blockHandle(page);
		await expect(
			handle.getByRole("button", { name: "Insert below" }),
		).toHaveCount(0);
		const grip = handle.getByRole("button", { name: "Block actions" });
		await expect(grip).toHaveAttribute("draggable", "false");
		await grip.click();
		const menu = page.getByRole("menu", { name: "Block actions" });
		await expect(menu).toBeVisible();
		for (const name of [
			"Turn into",
			"Move up",
			"Move down",
			"Duplicate",
			"Delete",
		])
			await expect(menu.getByRole("menuitem", { name })).toHaveCount(0);
		await menu.getByRole("menuitem", { name: "Go to reference" }).click();
		await settleFrames(page);
		await expect
			.poll(() =>
				page.evaluate(() => window.__postkit!.view.state.selection.from),
			)
			.toBeGreaterThan(0);
		await expect(reference(page, "1")).toBeInViewport();
	});
});
