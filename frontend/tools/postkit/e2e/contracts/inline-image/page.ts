import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import {
	releaseEditor,
	settleFrames,
	syncSelection,
	waitForRenders,
	waitForSaved,
} from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { openSettings } from "../../helpers/inspector";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { press } from "../keys";
import type { ContractContext } from "../run";

export const PANEL = "[data-postkit-inspector]";
export const SETTINGS = "Inline image settings";
export const GLYPH = "./f0a77f269fae089b.avif";
export const BEFORE = "its okey ";
export const LINE = `${BEFORE}![](${GLYPH}), quiet, big, cheap, couple ancient places to visit, cheap e-bikes`;
export const ANCHOR = "Itatur? Quiatae cullecum ";

const EMOJI = 'Bonked again <Emoji icon="bonk" /> mid-sentence.\n';

export const variantOf = (real: string) => {
	if (!real.includes(EMOJI))
		throw new Error("the real post lost its Emoji line");
	return real.replace(EMOJI, `${EMOJI}\n${LINE}\n`);
};

export const openVariant = async ({ page, before }: ContractContext) => {
	const fixture = useFixture("markdown");
	const source = variantOf(before);
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save");
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
	return source;
};

export const glyph = (page: Page) =>
	page.locator(".postkit-content .postkit-inline-image").first();

export const selectedType = (page: Page) =>
	page.evaluate(() => {
		const { selection } = window.__postkit!.view.state;
		const node = (selection as { node?: { type: { name: string } } }).node;
		return node ? node.type.name : selection.toJSON().type;
	});

export const openGlyphSettings = async (page: Page) => {
	const target = glyph(page);
	await target.evaluate((node) => node.scrollIntoView({ block: "center" }));
	await settleFrames(page);
	const dialog = await openSettings(page, target.locator("img"), SETTINGS);
	await settleFrames(page);
	return dialog;
};

export const closePanel = async (page: Page) => {
	await page.keyboard.press("Escape");
	await expect(page.locator(PANEL)).toBeHidden();
	await settleFrames(page);
};

export const expectedFile = (name: string) =>
	readFile(path.join(CONTRACTS_EXPECTED, `inline-image.${name}.mdx`), "utf8");

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) => {
	await waitForSaved(page);
	await expect
		.poll(readDisk, { message: `disk equals inline-image.${name}` })
		.toBe(await expectedFile(name));
};

export const undoTo = async (
	{ page, readDisk }: ContractContext,
	source: string,
	message: string,
) => {
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
	await waitForSaved(page);
	await expect.poll(readDisk, { message }).toBe(source);
};

export const caretAfterBefore = async ({ caretAt, page }: ContractContext) => {
	await caretAt(BEFORE);
	await syncSelection(page);
};
