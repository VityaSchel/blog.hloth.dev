import { expect, test, type Page } from "@playwright/test";
import {
	openEditor,
	resetFixture,
	settleFrames,
	waitForRenders,
} from "../helpers/editor";
import { fixtureSource } from "../helpers/server";
import { grabHandle } from "../helpers/drag";
import { openSubmenu, viewFocused } from "../helpers/surfaces";
import {
	MOD,
	blockState,
	expectDisk,
	highlighted,
	paragraph,
	press,
	removeBlocks,
	selectBlockOf,
	shootThemes,
} from "../helpers/block-selection";
import {
	CALLOUT,
	IMAGE,
	IMPORT,
	component,
	separated,
	pieceInsets,
} from "../helpers/block-selection-parts";

const FOX =
	"The quick brown fox jumps over the lazy dog and keeps running along the river.";
const SECOND =
	"Second paragraph with a [link to the blog](https://blog.hloth.dev) and some **bold** words to select.";

const fox = (page: Page) => paragraph(page, "quick brown fox");
const item = (page: Page, text: string) =>
	page.locator(".postkit-content li", { hasText: text });

const foxAndSecond = async (page: Page) => {
	await selectBlockOf(page, fox(page));
	await press(page, "Shift+ArrowDown");
	expect((await blockState(page)).texts).toHaveLength(2);
};

const openGripMenu = async (page: Page) => {
	const grip = await grabHandle(page, fox(page));
	await expect(
		page.getByRole("button", { name: "Block actions, 2 blocks selected" }),
	).toBeVisible();
	await page.mouse.click(grip.x + grip.width / 2, grip.y + grip.height / 2);
	const menu = page.getByRole("menu", { name: "Block actions" });
	await expect(menu).toBeVisible();
	return menu;
};

const editorFocused = (page: Page) =>
	page.evaluate(() => ({
		view: window.__postkit!.view.hasFocus(),
		active: document.activeElement?.classList.contains("ProseMirror") ?? false,
	}));

for (const width of [720, 1280])
	test.describe(`block selection with components · ${width}px`, () => {
		test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

		test.beforeEach(async ({ page }) => {
			await openEditor(page);
			await waitForRenders(page);
		});

		test.afterEach(({ page }) => resetFixture(page));

		test("grip menu Delete keeps focus in the editor and one undo restores the bytes", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await foxAndSecond(page);
			const menu = await openGripMenu(page);
			await menu.getByRole("menuitem", { name: "Delete" }).click();
			await expectDisk(page, removeBlocks(source, FOX, SECOND));
			await expect
				.poll(() => editorFocused(page))
				.toEqual({ view: true, active: true });
			await press(page, `${MOD}+z`);
			await expectDisk(page, source);
		});

		test("grip menu Turn into heading converts both blocks and keeps the selection", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await foxAndSecond(page);
			await openGripMenu(page);
			const submenu = await openSubmenu(page);
			await submenu.getByRole("menuitemradio", { name: /Heading 2/ }).click();
			await expectDisk(
				page,
				source.replace(FOX, `## ${FOX}`).replace(SECOND, `## ${SECOND}`),
			);
			expect((await blockState(page)).texts).toHaveLength(2);
			expect(await viewFocused(page)).toBe(true);
			await press(page, `${MOD}+z`);
			await expectDisk(page, source);
		});

		test("a plain click inside a block selection puts the caret where it lands", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await selectBlockOf(page, item(page, "item two"));
			await press(page, "Shift+ArrowUp");
			expect((await blockState(page)).texts).toEqual(["item one", "item two"]);
			await item(page, "item two").click();
			await settleFrames(page);
			const caret = await page.evaluate(() => {
				const { selection } = window.__postkit!.view.state;
				return {
					type: (selection.toJSON() as { type: string }).type,
					text: selection.$from.parent.textContent,
				};
			});
			expect(caret).toEqual({ type: "text", text: "item two" });
			await press(page, "Escape");
			expect((await blockState(page)).texts).toEqual(["item two"]);
			await press(page, "Tab");
			await expectDisk(page, source.replace("- item two", "  - item two"));
		});

		test("Shift+click on component chrome extends the block selection", async ({
			page,
		}) => {
			await selectBlockOf(page, fox(page));
			await component(page, "Image")
				.locator("img")
				.first()
				.click({ modifiers: ["Shift"] });
			await settleFrames(page);
			expect((await blockState(page)).texts).toHaveLength(5);
			await expect(highlighted(page)).toHaveCount(5);
			await expect(page.getByRole("dialog")).toHaveCount(0);
			await selectBlockOf(page, fox(page));
			await component(page, "Callout").click({
				modifiers: ["Shift"],
				position: { x: 6, y: 6 },
			});
			await settleFrames(page);
			expect((await blockState(page)).texts).toHaveLength(4);
			await expect(highlighted(page)).toHaveCount(4);
			await shootThemes(
				page,
				`components-${width}`,
				component(page, "Callout"),
			);
		});

		test("block highlight stays inside the content column with even insets", async ({
			page,
		}) => {
			await selectBlockOf(page, fox(page));
			await press(page, "Shift+ArrowDown", 5);
			const insets = await pieceInsets(page);
			expect(insets.length).toBe(6);
			for (const inset of insets) {
				expect(inset.edge).toBeGreaterThanOrEqual(4);
				expect(inset.left).toBeGreaterThanOrEqual(2);
				expect(Math.abs(inset.left - inset.right)).toBeLessThanOrEqual(0.5);
				expect(inset.ring).toBe(true);
			}
			expect(separated(insets)).toBe(true);
			await shootThemes(page, `insets-${width}`, fox(page));
		});

		test("deleting a selected Image also drops its unused import, one undo restores it", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await selectBlockOf(page, component(page, "Callout").locator("p"));
			expect((await blockState(page)).texts).toHaveLength(1);
			await component(page, "Image")
				.locator("figcaption")
				.click({ modifiers: ["Shift"] });
			await settleFrames(page);
			expect((await blockState(page)).texts).toHaveLength(2);
			await press(page, "Backspace");
			await expectDisk(
				page,
				source
					.replace(`${CALLOUT}\n\n`, "")
					.replace(`${IMPORT}\n\n`, "")
					.replace(`${IMAGE}\n\n`, ""),
			);
			await press(page, `${MOD}+z`);
			await expectDisk(page, source);
		});
	});
