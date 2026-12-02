import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator } from "@playwright/test";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import type { ContractContext } from "../../helpers/contract-types";
import { syncSelection, waitForSaved } from "../../helpers/editor";
import { press } from "../keys";
import { block, expectFile, keys, pasteOnNewLine, YOUTUBE } from "./page";

const ACTIONS = "[role=menu][aria-label='Block actions']";
const TYPED = "A talk";
const EDITED = "A talk about mold";
const TYPED_FILE = "paste-url.embed-caption.mdx";
const EDITED_FILE = "paste-url.embed-caption-edited.mdx";

const placement = (embed: Locator) =>
	embed.evaluate((dom) => {
		const caption = dom.querySelector(":scope > figcaption");
		const player = dom.querySelector(":scope > [data-island] > figure");
		if (!caption || !player) return null;
		const top = caption.getBoundingClientRect().top;
		return {
			below: top >= player.getBoundingClientRect().bottom,
			outside: caption.closest("[data-island]") === null,
			captions: dom.querySelectorAll("figcaption").length,
		};
	});

const expectBelow = (embed: Locator) =>
	expect
		.poll(() => placement(embed), {
			message: "the caption sits under the player",
		})
		.toEqual({ below: true, outside: true, captions: 1 });

const expectRestored = async (context: ContractContext, caption: Locator) => {
	const files = await Promise.all(
		[EDITED_FILE, TYPED_FILE].map((name) =>
			readFile(path.join(CONTRACTS_EXPECTED, name), "utf8"),
		),
	);
	await waitForSaved(context.page);
	await expect
		.poll(async () => files.indexOf(await context.readDisk()), {
			message: `disk equals expected/${EDITED_FILE}, or expected/${TYPED_FILE} when the typing and the deletion were one ⌘Z step`,
		})
		.toBeGreaterThanOrEqual(0);
	const index = files.indexOf(await context.readDisk());
	await expect(caption).toHaveText([EDITED, TYPED][index]!);
};

export const captionEmbed = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, YOUTUBE);
	await keys(page, "ArrowDown", "ArrowDown", "Enter");
	await expectFile(context, "paste-url.embed.mdx");
	const embed = block(page, "Embed").last();
	const caption = embed.locator(":scope > figcaption");
	await embed.click({ button: "right", position: { x: 24, y: 40 } });
	await page
		.locator(ACTIONS)
		.getByRole("menuitem", { name: "Add caption" })
		.click();
	await syncSelection(page);
	await page.keyboard.type(TYPED);
	await expectFile(context, TYPED_FILE);
	await expect(caption, "drawn under the embed").toHaveText(TYPED);
	await expectBelow(embed);
	await press(page, "history.undo");
	await expectFile(context, "paste-url.embed.mdx");
	await press(page, "history.redo");
	await expectFile(context, TYPED_FILE);
	await expect(caption).toHaveText(TYPED);
	await page.keyboard.type(EDITED.slice(TYPED.length));
	await expectFile(context, EDITED_FILE);
	await keys(page, ...Array<string>(EDITED.length).fill("Backspace"));
	await expectFile(context, "paste-url.embed.mdx");
	await press(page, "history.undo");
	await expectRestored(context, caption);
	await expectBelow(embed);
	await press(page, "history.redo");
	await expectFile(context, "paste-url.embed.mdx");
	await press(page, "history.undo");
	await expectRestored(context, caption);
};
