import { expect, test } from "@playwright/test";
import { selectText, waitForSaved } from "../helpers/editor";
import {
	readRealPost,
	realSource,
	resetRealPost,
	TEXT_BLOCK,
	writeRealPost,
	openRealPost,
} from "../helpers/real-post";
import {
	checkedStyle,
	quotedCode,
	sameOnPage,
	toolbarStyle,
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

const LIST_LINE = /^- (List|Another|And another) item$/;
const MARKDOWN_CODE =
	"   ```markdown\n   - List item\n   - Another item\n   - And another item\n   ```";

const STEPS: TurnStep[] = [
	{ pick: "Code block", css: "pre", line: "```\n" + TURN_TEXT + "\n```" },
	{ pick: "Quote", css: "blockquote > p", line: `> ${TURN_TEXT}` },
	{ pick: "Paragraph", css: "p", line: TURN_TEXT },
	{ pick: "Heading 2", css: "h2", line: `## ${TURN_TEXT}` },
	{ pick: "Bulleted list", css: "ul > li", line: `- ${TURN_TEXT}` },
	{ pick: "Numbered list", css: "ol > li", line: `1. ${TURN_TEXT}` },
	{ pick: "Paragraph", css: "p", line: TURN_TEXT },
];

test.describe("real post · turn into", () => {
	test.beforeEach(async ({ page }) => {
		await writeRealPost();
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · the conversion matrix round trips with the right checked type in both menus", async ({
		page,
	}) => {
		await walkTurnMatrix(page, gateOr(STEPS, STEPS.slice(0, 1)), turnInto);
	});

	test("b · a code block turned into a quote turns back into code", async ({
		page,
	}) => {
		const original = await realSource();
		const code = page
			.locator(".postkit-content pre", {
				hasText: "<title>Example HTML5 Document</title>",
			})
			.first();
		await turnInto(page, code, "Quote");
		const quote = page
			.locator(".postkit-content blockquote", { hasText: "<!doctype html>" })
			.first();
		await expect(quote.locator(":scope > p")).toHaveCount(10);
		const first = quote.locator(":scope > p").first();
		expect(await checkedStyle(page, first)).toBe("Quote");
		await selectText(page, first, 0.5);
		const menu = await openToolbarMenu(page, "Text style");
		await expect(
			menu.locator('[role="menuitemradio"][aria-checked="true"]'),
		).toHaveText(/Quote/);
		await menu.getByRole("menuitemradio", { name: "Code block" }).click();
		const restored = page
			.locator(".postkit-content pre", { hasText: "<!doctype html>" })
			.last();
		await expect(restored).toContainText(
			"<title>Example HTML5 Document</title>",
		);
		expect(await checkedStyle(page, restored)).toBe("Code block");
		await waitForSaved(page);
		const file = await readRealPost();
		expect(file).not.toContain("> <!doctype html>");
		expect(
			file.replace("```\n<!doctype html>", "```html\n<!doctype html>"),
		).toBe(original);
	});

	test("c · a three-line code block becomes one paragraph per line", async ({
		page,
	}) => {
		const original = await realSource();
		const code = turnBlock(page, "pre", "- Another item");
		await turnInto(page, code, "Paragraph");
		const paragraphs = page.locator(`.postkit-content li > ${TEXT_BLOCK}`, {
			hasText: LIST_LINE,
		});
		await expect(paragraphs).toHaveCount(3);
		await expect(turnBlock(page, "pre", "- Another item")).toHaveCount(0);
		expect(await checkedStyle(page, paragraphs.nth(1))).toBe("Numbered list");
		expect(await toolbarStyle(page, paragraphs.nth(1))).toBe("Numbered list");
		await waitForSaved(page);
		await expect
			.poll(readRealPost)
			.toBe(
				original.replace(
					MARKDOWN_CODE,
					"\n   \\- List item\n\n   \\- Another item\n\n   \\- And another item",
				),
			);
		await sameOnPage(page, paragraphs, "p", LIST_LINE);
	});

	test("d · a heading inside a quote turned into code leaves the quote", async ({
		page,
	}) => {
		const quoted = await quotedCode(page);
		const heading = turnBlock(page, "blockquote > h3", /^Syntax$/);
		expect(await checkedStyle(page, heading)).toBe("Heading 3");
		await turnInto(page, heading, "Code block");
		const code = turnBlock(page, "pre", /^Syntax$/);
		await expect(code).toHaveCount(1);
		expect(await quotedCode(page)).toBe(quoted);
		expect(await checkedStyle(page, code)).toBe("Code block");
		await waitForSaved(page);
		const file = await readRealPost();
		expect(file).not.toContain("> ```\n> Syntax");
		expect(file).toContain("```\nSyntax\n```");
		await sameOnPage(page, code, "pre", /^Syntax$/);
	});
});
