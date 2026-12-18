import { expect, test } from "@playwright/test";
import { waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	resetRealPost,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	quotedCode,
	sameOnPage,
	selectAcross,
	toolbarTurnInto,
	turnInto,
} from "../helpers/turn-into";
import {
	TURN_TEXT,
	turnBlock,
	walkTurnMatrix,
	type TurnStep,
} from "../helpers/turn-matrix";
import { openToolbarMenu } from "../helpers/surfaces";
import { gateOr } from "../helpers/deep";

const TOOLBAR_STEPS: TurnStep[] = [
	{ pick: "Heading 3", css: "h3", line: `### ${TURN_TEXT}` },
	{ pick: "Quote", css: "blockquote > p", line: `> ${TURN_TEXT}` },
	{ pick: "Bulleted list", css: "ul > li", line: `- ${TURN_TEXT}` },
	{ pick: "Numbered list", css: "ol > li", line: `1. ${TURN_TEXT}` },
	{ pick: "Paragraph", css: "p", line: TURN_TEXT },
	{ pick: "Code block", css: "pre", line: "```\n" + TURN_TEXT + "\n```" },
];

const XERUM = "Xerum, quo qui aut unt";

const fences = (file: string) => file.match(/^> ```/gm)?.length ?? 0;

test.describe("real post · turn into", () => {
	test.beforeEach(async ({ page }) => {
		await writeRealPost();
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("e · the toolbar Text style menu converts through the matrix", async ({
		page,
	}) => {
		await walkTurnMatrix(
			page,
			gateOr(TOOLBAR_STEPS, TOOLBAR_STEPS.slice(0, 1)),
			toolbarTurnInto,
		);
	});

	test("f · a selection from a quote into the next paragraph becomes code outside the quote", async ({
		page,
	}) => {
		const quoted = await quotedCode(page);
		await turnInto(page, turnBlock(page, "p", XERUM), "Quote");
		const quote = turnBlock(page, "blockquote > p", XERUM);
		await expect(quote).toHaveCount(1);
		await waitForSaved(page);
		const before = fences(await readRealPost());
		await selectAcross(page, quote, turnBlock(page, "p"));
		await (
			await openToolbarMenu(page, "Text style")
		)
			.getByRole("menuitemradio", { name: "Code block" })
			.click();
		const code = turnBlock(page, "pre", XERUM);
		await expect(code).toHaveCount(1);
		await expect(code).toContainText("Itatur? Quiatae");
		await expect(turnBlock(page, "blockquote", XERUM)).toHaveCount(0);
		expect(await quotedCode(page)).toBe(quoted);
		await waitForSaved(page);
		const file = await readRealPost();
		expect(fences(file)).toBe(before);
		expect(file).toMatch(/^```\nXerum, quo qui aut unt.*\nItatur\? Quiatae/m);
		await sameOnPage(page, code, "pre", XERUM);
	});
});
