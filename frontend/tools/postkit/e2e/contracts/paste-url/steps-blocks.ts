import { expect } from "@playwright/test";
import { waitForSaved } from "../../helpers/editor";
import type { ContractContext } from "../../helpers/contract-types";
import { press } from "../keys";
import {
	block,
	EXAMPLE,
	expectFile,
	expectMenu,
	FIRST,
	HINT,
	keys,
	menu,
	pasteAt,
	pasteOnNewLine,
	SPOTIFY,
	YOUTUBE,
} from "./page";

export const exampleCard = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, EXAMPLE);
	await expectMenu(page, ["Link", "Rich link"]);
	await keys(page, "ArrowDown", "ArrowDown", "Enter");
	await expect(menu(page)).toBeHidden();
	await expectFile(context, "paste-url.example-card.mdx");
	const card = block(page, "RichLink").last();
	await expect(card).toContainText("Example Domain");
	await expect(card.locator(HINT)).toHaveCount(0);
};

export const undoRedo = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, YOUTUBE);
	await keys(page, "ArrowDown", "ArrowDown", "Enter");
	await expectFile(context, "paste-url.embed.mdx");
	await press(page, "history.undo");
	await expectFile(context, "paste-url.link.mdx");
	await expect(menu(page), "undo never reopens the menu").toBeHidden();
	await press(page, "history.undo");
	await waitForSaved(page);
	await expect.poll(context.readDisk).toBe(context.before);
	await press(page, "history.redo");
	await expectFile(context, "paste-url.link.mdx");
	await press(page, "history.redo");
	await expectFile(context, "paste-url.embed.mdx");
	await expect(menu(page)).toBeHidden();
};

export const sentenceBlockBelow = async (context: ContractContext) => {
	const { page } = context;
	await context.caretAt("First paragraph");
	await pasteAt(page, YOUTUBE);
	await expectMenu(page, ["Link", "Embed", "Rich link"]);
	await expect(menu(page).getByRole("option", { name: "Embed" })).toContainText(
		"YouTube player below the paragraph",
	);
	await keys(page, "ArrowDown", "ArrowDown", "Enter");
	await expectFile(context, "paste-url.sentence.mdx", [FIRST]);
};

export const unfetchedPreviews = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, YOUTUBE);
	await menu(page).getByRole("option", { name: "Rich link" }).click();
	await expectFile(context, "paste-url.card.mdx");
	const card = block(page, "RichLink").last();
	await expect(card).toContainText(YOUTUBE);
	await expect(card.locator(HINT)).toHaveText(
		/^\s*Couldn't fetch the preview\. Previews are offline in this test run\.\s*Retry$/,
	);
	await pasteOnNewLine(context, YOUTUBE);
	await keys(page, "ArrowDown", "ArrowDown", "Enter");
	const video = block(page, "Embed").last();
	await expect(video).toContainText("Load embedded YouTube widget");
	await expect(video.locator(HINT)).toBeVisible();
};

export const fetchedSpotify = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, SPOTIFY);
	await expectMenu(page, ["Link", "Embed", "Rich link"]);
	await keys(page, "ArrowDown", "ArrowDown", "Enter");
	const track = block(page, "Embed").last();
	await expect(track).toContainText("Parity track");
	await expect(track.locator(HINT)).toHaveCount(0);
};
