import { expect, test, type Page } from "@playwright/test";
import { syncSelection, waitForSaved } from "../helpers/editor";
import {
	caretAtParagraphEnd,
	openRealPost,
	readRealPost,
	realSource,
	resetRealPost,
	writeRealPost,
} from "../helpers/real-post";
import { PLACEHOLDERS } from "../helpers/placeholders";
import {
	BLANK_CARD_KEYS,
	cardOf,
	centerBlank,
	knownDefect,
	selectByBody,
	selectedOn,
} from "../helpers/blank-cards";

const EMBED = PLACEHOLDERS[0];
const LINK = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const ANCHOR = "Before the blank Embed.";

const lastBlankEmbed = (page: Page) =>
	page
		.locator(
			'.postkit-content .postkit-component.is-blank[data-component="Embed"]',
		)
		.last();

const cardInputFocused = (page: Page) =>
	page.evaluate(
		() =>
			document.activeElement?.tagName === "INPUT" &&
			document.activeElement.closest("[data-blank-card]") !== null,
	);

test.use({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
test.afterEach(({ page }) => resetRealPost(page));

test("b6 · a link typed in the card applies on Escape", async ({ page }) => {
	await writeRealPost(
		`${(await realSource()).trimEnd()}\n\n${ANCHOR}\n\n${EMBED.source}\n`,
	);
	await openRealPost(page);
	const block = await centerBlank(page, { ...EMBED, locate: lastBlankEmbed });
	await selectByBody(page, block);
	await page.keyboard.press("Enter");
	await expect.poll(() => cardInputFocused(page)).toBe(true);
	await page.keyboard.type(LINK);
	await page.keyboard.press("Escape");
	await waitForSaved(page);
	await expect.poll(readRealPost).toContain(`<Embed url="${LINK}" />`);
});

test("b7 · /embed inserts a selected blank card: Enter focuses its input and Mod-Enter opens settings", async ({
	page,
}) => {
	test.fail(knownDefect(BLANK_CARD_KEYS), BLANK_CARD_KEYS);
	await writeRealPost(`${(await realSource()).trimEnd()}\n\n${ANCHOR}\n`);
	await openRealPost(page);
	await caretAtParagraphEnd(page, ANCHOR);
	await page.keyboard.press("Enter");
	await page.keyboard.type("/embed");
	const palette = page.getByRole("dialog", { name: "Insert" });
	await expect(palette).toBeVisible();
	await page.keyboard.press("Enter");
	await expect(palette).toHaveCount(0);
	const settings = page.getByRole("dialog", { name: EMBED.settings });
	await expect(settings).toHaveCount(0);
	const inserted = lastBlankEmbed(page);
	await syncSelection(page);
	expect(await selectedOn(cardOf(inserted))).toBe(true);
	await page.keyboard.press("Enter");
	await expect.poll(() => cardInputFocused(page)).toBe(true);
	await page.keyboard.press("ControlOrMeta+Enter");
	await expect(settings).toBeVisible();
});
