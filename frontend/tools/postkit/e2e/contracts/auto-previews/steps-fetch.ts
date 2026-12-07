import { expect } from "@playwright/test";
import type { ContractContext } from "../../helpers/contract-types";
import { collectErrors } from "../../helpers/contract-page";
import { syncSelection } from "../../helpers/editor";
import { hoverBlockStart } from "../../helpers/real-post";
import { block, expectFile, LAST, SPOTIFY } from "../paste-url/page";
import {
	CARD_URL,
	count,
	expectFetched,
	fresh,
	inspectorField,
	newestEmbed,
	linkFiles,
	pasteAs,
	quiet,
	saved,
	statusOf,
	withStub,
	youtube,
	youtubeFiles,
} from "./page";

const PASTED = "autoprevEm1";
const PALETTE = "autoprevPa1";
const SOURCE = "autoprevSr1";
const RAW = "{/* postkit-contract-raw */}";
const FROM = "autoprevCh1";
const TO = "autoprevCh2";

export const pastedEmbed = async (context: ContractContext) => {
	const { page } = context;
	const errors = collectErrors(page);
	await fresh(youtubeFiles(PASTED));
	await withStub(page, { delayMs: 1200 }, async (stub) => {
		await pasteAs(context, youtube(PASTED), "Embed");
		await expectFile(context, "auto-previews.embed.mdx");
		const video = newestEmbed(page);
		await expect(statusOf(video)).toHaveText("Fetching preview…");
		await expect(statusOf(video)).toHaveAttribute(
			"data-postkit-preview-hint",
			"fetching",
		);
		await expectFetched(video, `Stub video ${PASTED}`);
		await expect.poll(() => count(stub, "www.youtube.com/oembed")).toBe(1);
		expect(saved(`youtube-${PASTED}.json`)).toBe(true);
		expect(saved(`youtube-${PASTED}.jpg`)).toBe(true);
	});
	expect(await context.readDisk()).not.toContain("Stub video");
	expect(errors, "console errors and page errors").toEqual([]);
};

export const pastedCard = async (context: ContractContext) => {
	const { page } = context;
	await fresh(linkFiles(CARD_URL));
	await withStub(page, { delayMs: 800 }, async (stub) => {
		await pasteAs(context, CARD_URL, "Rich link");
		await expectFile(context, "auto-previews.card.mdx");
		const card = block(page, "RichLink").last();
		await expect(statusOf(card)).toHaveText("Fetching preview…");
		await expectFetched(card, "Stub page autoprev-card");
		await expect(card).toContainText("Stub site");
		await expect(card.locator("img")).toHaveCount(1);
		await expect
			.poll(() => count(stub, "stub.example.com/autoprev-card"))
			.toBe(1);
		expect(linkFiles(CARD_URL).every(saved)).toBe(true);
	});
};

export const changedUrl = async (context: ContractContext) => {
	const { page } = context;
	await fresh(youtubeFiles(FROM), youtubeFiles(TO));
	await withStub(page, {}, async (stub) => {
		await pasteAs(context, youtube(FROM), "Embed");
		const video = newestEmbed(page);
		await expectFetched(video, `Stub video ${FROM}`);
		await quiet(page);
		const url = await inspectorField(page, video, "Embed", "URL");
		await url.fill(youtube(TO));
		await url.press("Tab");
		await expectFile(context, "auto-previews.changed.mdx");
		await expectFetched(newestEmbed(page), `Stub video ${TO}`);
		await expect.poll(() => count(stub, "www.youtube.com/oembed")).toBe(2);
		expect(saved(`youtube-${TO}.json`)).toBe(true);
	});
};

export const existingKept = async (context: ContractContext) => {
	const { page } = context;
	await withStub(page, {}, async (stub) => {
		await pasteAs(context, SPOTIFY, "Embed");
		const track = newestEmbed(page);
		await expect(track).toContainText("Parity track");
		await quiet(page);
		await expect(statusOf(track)).toHaveCount(0);
		expect(stub.requests, "a saved preview is not fetched").toEqual([]);
	});
};

export const paletteEmbed = async (context: ContractContext) => {
	const { page } = context;
	await fresh(youtubeFiles(PALETTE));
	await withStub(page, { delayMs: 800 }, async (stub) => {
		await context.caretAt(LAST);
		await page.keyboard.press("Enter");
		await page.keyboard.type("/embed");
		const palette = page.getByRole("dialog", { name: "Insert" });
		await expect(palette).toBeVisible();
		await page.keyboard.press("Enter");
		await expect(palette).toHaveCount(0);
		await syncSelection(page);
		await page.keyboard.press("Enter");
		await expect(page.locator("[data-blank-card] input")).toBeFocused();
		expect(stub.requests, "a blank card fetches nothing").toEqual([]);
		await page.keyboard.type(youtube(PALETTE));
		await page.keyboard.press("Enter");
		await expectFile(context, "auto-previews.palette.mdx");
		const video = newestEmbed(page);
		await expect(statusOf(video)).toHaveText("Fetching preview…");
		await expectFetched(video, `Stub video ${PALETTE}`);
		await expect.poll(() => count(stub, "www.youtube.com/oembed")).toBe(1);
	});
};

export const sourceEmbed = async (context: ContractContext) => {
	const { page } = context;
	await fresh(youtubeFiles(SOURCE));
	await withStub(page, {}, async (stub) => {
		await hoverBlockStart(
			page,
			page.locator(".postkit-content .postkit-opaque").first(),
		);
		await page.getByRole("button", { name: "Block actions" }).click();
		await page
			.getByRole("menu", { name: "Block actions" })
			.getByRole("menuitem", { name: "Edit source" })
			.click();
		const dialog = page.getByRole("dialog", { name: "Block source" });
		await dialog
			.getByRole("textbox", { name: "Block source" })
			.fill(`<Embed url="${youtube(SOURCE)}" />`);
		await dialog.getByRole("button", { name: "Apply" }).click();
		await expectFile(context, "auto-previews.source.mdx", [RAW]);
		await expect
			.poll(() => saved(`youtube-${SOURCE}.json`), { timeout: 20_000 })
			.toBe(true);
		await expect.poll(() => count(stub, "www.youtube.com/oembed")).toBe(1);
		await expect(dialog).toHaveCount(0);
	});
};
