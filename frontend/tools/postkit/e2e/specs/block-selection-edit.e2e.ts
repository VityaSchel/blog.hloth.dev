import { expect, test, type Page } from "@playwright/test";
import {
	caretToLineEnd,
	openEditor,
	placeCaret,
	resetFixture,
	settleFrames,
	waitForRenders,
} from "../helpers/editor";
import { fixtureSource } from "../helpers/server";
import {
	MOD,
	blockState,
	expectDisk,
	paragraph,
	press,
	removeBlocks,
	selectBlockOf,
} from "../helpers/block-selection";
import {
	openRealPost,
	readRealPost,
	resetRealPost,
} from "../helpers/real-post";

const HEADING = "## First heading";
const FOX =
	"The quick brown fox jumps over the lazy dog and keeps running along the river.";
const SECOND =
	"Second paragraph with a [link to the blog](https://blog.hloth.dev) and some **bold** words to select.";
const CLOSING =
	'Closing paragraph with an inline <Emoji icon="cool" /> emoji at the end.';

const foxAndSecond = async (page: Page) => {
	await selectBlockOf(page, paragraph(page, "quick brown fox"));
	await press(page, "Shift+ArrowDown");
	expect((await blockState(page)).texts).toHaveLength(2);
};

for (const width of [720, 1280])
	test.describe(`block selection edits · ${width}px`, () => {
		test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

		test.describe("fixture", () => {
			test.beforeEach(async ({ page }) => {
				await openEditor(page);
				await waitForRenders(page);
			});

			test.afterEach(({ page }) => resetFixture(page));

			test("cut removes the blocks and paste puts the same MDX back", async ({
				page,
			}) => {
				const source = await fixtureSource();
				await foxAndSecond(page);
				await press(page, `${MOD}+x`);
				const cut = removeBlocks(source, FOX, SECOND);
				await expectDisk(page, cut);
				await placeCaret(page, paragraph(page, "Closing paragraph"));
				await caretToLineEnd(page);
				await press(page, "Enter");
				await press(page, `${MOD}+v`);
				await expectDisk(
					page,
					cut.replace(CLOSING, `${CLOSING}\n\n${FOX}\n\n${SECOND}`),
				);
			});

			test("paste replaces a block selection", async ({ page }) => {
				const source = await fixtureSource();
				await selectBlockOf(page, paragraph(page, "Second paragraph"));
				await press(page, `${MOD}+c`);
				await selectBlockOf(page, paragraph(page, "Closing paragraph"));
				await press(page, `${MOD}+v`);
				await expectDisk(page, source.replace(CLOSING, SECOND));
			});

			test("Tab and Shift+Tab indent the selected list item", async ({
				page,
			}) => {
				const source = await fixtureSource();
				const item = page.locator(".postkit-content li", {
					hasText: "item two",
				});
				await selectBlockOf(page, item);
				await press(page, "Tab");
				await expectDisk(page, source.replace("- item two", "  - item two"));
				await press(page, "Shift+Tab");
				await expectDisk(page, source);
			});

			test("Mod+Alt+2 turns every selected block into a heading", async ({
				page,
			}) => {
				const source = await fixtureSource();
				await foxAndSecond(page);
				await press(page, `${MOD}+Alt+2`);
				await expectDisk(
					page,
					source.replace(FOX, `## ${FOX}`).replace(SECOND, `## ${SECOND}`),
				);
				expect((await blockState(page)).texts).toHaveLength(2);
			});

			test("Mod+Shift+ArrowUp moves the whole selection above the heading", async ({
				page,
			}) => {
				const source = await fixtureSource();
				await foxAndSecond(page);
				await press(page, `${MOD}+Shift+ArrowUp`);
				await expectDisk(
					page,
					source.replace(
						`${HEADING}\n\n${FOX}\n\n${SECOND}`,
						`${FOX}\n\n${SECOND}\n\n${HEADING}`,
					),
				);
				expect((await blockState(page)).texts).toHaveLength(2);
			});
		});

		test.describe("real post", () => {
			test.beforeEach(({ page }) => openRealPost(page));
			test.afterEach(({ page }) => resetRealPost(page));

			test("select-all never includes the footnotes section and footnotes stay text", async ({
				page,
			}) => {
				const before = await readRealPost();
				const note = page
					.locator(".postkit-content [data-footnote] p", {
						hasText: "The above quote",
					})
					.first();
				await placeCaret(page, note);
				await press(page, "Escape");
				expect((await blockState(page)).type).not.toBe("block");
				await placeCaret(page, paragraph(page, "Itatur? Quiatae"));
				await press(page, `${MOD}+a`);
				await press(page, `${MOD}+a`);
				const after = await page.evaluate(() => {
					const { selection, doc } = window.__postkit!.view.state;
					return {
						type: (selection.toJSON() as { type: string }).type,
						next: doc.nodeAt(selection.to)?.type.name ?? null,
					};
				});
				expect(after).toEqual({ type: "block", next: "footnotes" });
				await page.keyboard.type("x");
				await settleFrames(page);
				expect(await readRealPost()).toBe(before);
			});
		});
	});
