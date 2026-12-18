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
import { grabHandle, liftGrip } from "../helpers/drag";
import { viewFocused } from "../helpers/surfaces";
import {
	MOD,
	blockState,
	expectDisk,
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
} from "../helpers/block-selection-parts";

const FOX =
	"The quick brown fox jumps over the lazy dog and keeps running along the river.";
const SECOND =
	"Second paragraph with a [link to the blog](https://blog.hloth.dev) and some **bold** words to select.";
const CLOSING =
	'Closing paragraph with an inline <Emoji icon="cool" /> emoji at the end.';
const ATTACHMENTS =
	"<Attachments>\n\t- [Fixture archive](https://example.com/fixture.zip)\n</Attachments>";

const fox = (page: Page) => paragraph(page, "quick brown fox");
const second = (page: Page) => paragraph(page, "Second paragraph");
const closing = (page: Page) => paragraph(page, "Closing paragraph");

const secondListCallout = async (page: Page) => {
	await selectBlockOf(page, second(page));
	await press(page, "Shift+ArrowDown", 2);
	expect((await blockState(page)).texts).toHaveLength(3);
};

const foxAndSecond = async (page: Page) => {
	await selectBlockOf(page, fox(page));
	await press(page, "Shift+ArrowDown");
	expect((await blockState(page)).texts).toHaveLength(2);
};

const selectComponents = async (page: Page) => {
	await selectBlockOf(page, component(page, "Callout").locator("p"));
	await component(page, "Attachments").click({
		modifiers: ["Shift"],
		position: { x: 6, y: 6 },
	});
	await settleFrames(page);
	expect((await blockState(page)).texts).toHaveLength(3);
};

for (const width of [720, 1280])
	test.describe(`block selection groups · ${width}px`, () => {
		test.use({ viewport: { width, height: 900 }, deviceScaleFactor: 2 });

		test.beforeEach(async ({ page }) => {
			await openEditor(page);
			await waitForRenders(page);
		});

		test.afterEach(({ page }) => resetFixture(page));

		test("Mod+Alt+2 on paragraph, list and Callout converts only the paragraph", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await secondListCallout(page);
			await press(page, `${MOD}+Alt+2`);
			await expectDisk(page, source.replace(SECOND, `## ${SECOND}`));
			expect((await blockState(page)).texts).toHaveLength(3);
			await shootThemes(
				page,
				`turn-mixed-${width}`,
				page.locator(".postkit-content h2", { hasText: "Second paragraph" }),
			);
			await press(page, `${MOD}+z`);
			await expectDisk(page, source);
		});

		test("grip Turn into on paragraph, list and Callout is disabled with a reason and changes nothing", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await secondListCallout(page);
			const grip = await grabHandle(page, second(page));
			await expect(
				page.getByRole("button", { name: "Block actions, 3 blocks selected" }),
			).toBeVisible();
			await page.mouse.click(grip.x + grip.width / 2, grip.y + grip.height / 2);
			await expect(
				page.getByRole("menu", { name: "Block actions" }),
			).toBeVisible();
			const turn = page.getByRole("menuitem", { name: /Turn into/ });
			await expect(turn).toHaveAttribute("aria-disabled", "true");
			await expect(turn).toHaveAccessibleDescription(
				/Mixed blocks can't share a style/,
			);
			await turn.click({ force: true });
			await expect(page.getByRole("menu", { name: "Turn into" })).toHaveCount(
				0,
			);
			await expectDisk(page, source);
		});

		test("dragging the grip of a two-block selection moves both blocks byte for byte", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await foxAndSecond(page);
			await liftGrip(page, await grabHandle(page, fox(page)));
			await closing(page).scrollIntoViewIfNeeded();
			const box = (await closing(page).boundingBox())!;
			const target = { x: box.x + box.width / 2, y: box.y + box.height - 3 };
			await page.mouse.move(target.x, target.y, { steps: 12 });
			await page.mouse.move(target.x, target.y + 0.5);
			await settleFrames(page);
			await page.mouse.up();
			await settleFrames(page);
			await expectDisk(
				page,
				removeBlocks(source, FOX, SECOND).replace(
					CLOSING,
					`${CLOSING}\n\n${FOX}\n\n${SECOND}`,
				),
			);
			expect((await blockState(page)).texts).toHaveLength(2);
			expect(await viewFocused(page)).toBe(true);
			await press(page, `${MOD}+z`);
			await expectDisk(page, source);
		});

		test("copy alone leaves the file untouched and pastes the same MDX", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await foxAndSecond(page);
			await press(page, `${MOD}+c`);
			await expectDisk(page, source);
			expect((await blockState(page)).texts).toHaveLength(2);
			await placeCaret(page, closing(page));
			await caretToLineEnd(page);
			await press(page, "Enter");
			await press(page, `${MOD}+v`);
			await expectDisk(
				page,
				source.replace(CLOSING, `${CLOSING}\n\n${FOX}\n\n${SECOND}`),
			);
		});

		test("typing and Enter over a component selection change nothing, delete undoes and redoes", async ({
			page,
		}) => {
			const source = await fixtureSource();
			await selectComponents(page);
			await page.keyboard.type("xyz");
			await settleFrames(page);
			expect((await blockState(page)).texts).toHaveLength(3);
			await press(page, "Enter");
			await expectDisk(page, source);
			await selectComponents(page);
			await press(page, "Backspace");
			const removed = removeBlocks(source, CALLOUT, IMPORT, IMAGE, ATTACHMENTS);
			await expectDisk(page, removed);
			await press(page, `${MOD}+z`);
			await expectDisk(page, source);
			await press(page, `${MOD}+Shift+z`);
			await expectDisk(page, removed);
		});
	});
