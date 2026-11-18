import { expect, test, type Page } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	blockAction,
	caretAtParagraphEnd,
	readRealPost,
	resetRealPost,
	openRealPost,
} from "../helpers/real-post";

type Step = { text: string; action: string; block: string };

const fruit = (...names: string[]) =>
	`#### Syntax\n\n- Fruit\n${names.map((name) => `  - ${name}\n`).join("")}- Dairy\n`;

const SAID =
	"Don't communicate by sharing memory, share memory by communicating.";
const SAID_LINE = `${SAID}[^3]`;
const SHOWN = SAID.replace("'", "’");
const CITE = "— <cite>Rob Pike</cite>[^1]";
const NESTED = "2\n    - 1\n    - 2\n    - 3\n      - 4";
const quote = (...lines: string[]) =>
	`${lines.map((line) => `> ${line}`).join("\n>\n")}\n`;

const ABBR = '\t<abbr title="">astro</abbr> > using jsx';
const clown = (...lines: string[]) =>
	`<Callout icon="clown">\n${lines.join("\n\n")}\n</Callout>`;

const expectSteps = async (
	page: Page,
	before: string,
	original: string,
	steps: Step[],
) => {
	for (const { text, action, block } of steps) {
		await blockAction(page, text, action);
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost(), { timeout: 10_000, message: action })
			.toBe(before.replace(original, block));
	}
};

test.describe("real post · handle actions on disk", () => {
	test.describe.configure({ timeout: 120_000 });

	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · a nested item moves and duplicates within its list", async ({
		page,
	}) => {
		const before = await readRealPost();
		const original = fruit("Apple", "Orange", "1", NESTED, "Banana");
		expect(before).toContain(original);
		await expectSteps(page, before, original, [
			{
				text: "Orange",
				action: "Move up",
				block: fruit("Orange", "Apple", "1", NESTED, "Banana"),
			},
			{ text: "Orange", action: "Move down", block: original },
			{
				text: "Orange",
				action: "Move down",
				block: fruit("Apple", "1", "Orange", NESTED, "Banana"),
			},
			{
				text: "Orange",
				action: "Duplicate",
				block: fruit("Apple", "1", "Orange", "Orange", NESTED, "Banana"),
			},
		]);
	});

	test("b · a quote paragraph moves and duplicates within its quote", async ({
		page,
	}) => {
		const before = await readRealPost();
		const original = quote(SAID_LINE, CITE);
		expect(before).toContain(original);
		await expectSteps(page, before, original, [
			{ text: SHOWN, action: "Move down", block: quote(CITE, SAID_LINE) },
			{ text: SHOWN, action: "Move up", block: original },
			{
				text: SHOWN,
				action: "Duplicate",
				block: quote(SAID_LINE, SAID_LINE, CITE),
			},
		]);
	});

	test("c · a slot paragraph moves, duplicates and deletes within its callout", async ({
		page,
	}) => {
		const before = await readRealPost();
		const original = clown(ABBR);
		expect(before).toContain(original);
		await caretAtParagraphEnd(page, "using jsx");
		await page.keyboard.press("Enter");
		await page.keyboard.type("Two.");
		await waitForSaved(page);
		await expect
			.poll(() => readRealPost(), { timeout: 10_000 })
			.toBe(before.replace(original, clown(ABBR, "\tTwo.")));
		await expectSteps(page, before, original, [
			{ text: "Two.", action: "Move up", block: clown("\tTwo.", ABBR) },
			{
				text: "Two.",
				action: "Duplicate",
				block: clown("\tTwo.", "\tTwo.", ABBR),
			},
			{ text: "Two.", action: "Delete", block: clown("\tTwo.", ABBR) },
			{ text: "Two.", action: "Move down", block: clown(ABBR, "\tTwo.") },
		]);
	});
});
