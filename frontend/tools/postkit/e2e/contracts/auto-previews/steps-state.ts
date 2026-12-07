import { expect } from "@playwright/test";
import type { ContractContext } from "../../helpers/contract-types";
import { collectErrors } from "../../helpers/contract-page";
import { waitForSaved } from "../../helpers/editor";
import { press } from "../keys";
import { block, expectFile, keys, LAST } from "../paste-url/page";
import {
	count,
	expectFetched,
	fresh,
	newestEmbed,
	pasteAs,
	quiet,
	statusOf,
	withStub,
	youtube,
	youtubeFiles,
} from "./page";

const FAILING = "autoprevRt1";
const DELETED = "autoprevUn1";
const REDONE = "autoprevRd1";
const OFFLINE = "autoprevOf1";
const SLOW = "autoprevSl1";
const TWICE = "autoprevTw1";

export const failedRetry = async (context: ContractContext) => {
	const { page } = context;
	await fresh(youtubeFiles(FAILING));
	await withStub(page, { fail: true }, async (stub) => {
		await pasteAs(context, youtube(FAILING), "Embed");
		const video = newestEmbed(page);
		const status = statusOf(video);
		await expect(status).toHaveText(
			/Couldn't fetch the preview\. The site answered 503\.\s*Retry/,
		);
		await expect(status).toHaveAttribute("role", "alert");
		await expect(video).not.toContainText("could not render");
		stub.set({ delayMs: 600 });
		await status.getByRole("button", { name: "Retry" }).click();
		await expect(status).toHaveText("Fetching preview…");
		await expectFetched(video, `Stub video ${FAILING}`);
		await expect.poll(() => count(stub, "www.youtube.com/oembed")).toBe(2);
	});
	await expectFile(context, "auto-previews.failed.mdx");
};

export const undoBringsBack = async (context: ContractContext) => {
	const { page } = context;
	await fresh(youtubeFiles(DELETED));
	await withStub(page, { delayMs: 700 }, async (stub) => {
		await pasteAs(context, youtube(DELETED), "Embed");
		await expectFetched(newestEmbed(page), `Stub video ${DELETED}`);
		await quiet(page);
		await keys(page, "Backspace");
		await waitForSaved(page);
		await expect.poll(context.readDisk).not.toContain(DELETED);
		await fresh(youtubeFiles(DELETED));
		await press(page, "history.undo");
		await expectFile(context, "auto-previews.undo.mdx");
		await expectFetched(newestEmbed(page), `Stub video ${DELETED}`);
		await expect.poll(() => count(stub, "www.youtube.com/oembed")).toBe(2);
	});
};

export const redoBringsBack = async (context: ContractContext) => {
	const { page } = context;
	await fresh(youtubeFiles(REDONE));
	await pasteAs(context, youtube(REDONE), "Embed");
	await expect(statusOf(newestEmbed(page))).toHaveAttribute(
		"data-postkit-preview-hint",
		"failed",
	);
	await press(page, "history.undo");
	await press(page, "history.undo");
	await waitForSaved(page);
	await expect.poll(context.readDisk).toBe(context.before);
	await withStub(page, {}, async (stub) => {
		await press(page, "history.redo");
		await press(page, "history.redo");
		await expectFile(context, "auto-previews.redo.mdx");
		await expectFetched(newestEmbed(page), `Stub video ${REDONE}`);
		await expect.poll(() => count(stub, "www.youtube.com/oembed")).toBe(1);
	});
};

export const offlineSaves = async (context: ContractContext) => {
	const { page } = context;
	const errors = collectErrors(page);
	await fresh(youtubeFiles(OFFLINE), youtubeFiles(SLOW));
	await pasteAs(context, youtube(OFFLINE), "Embed");
	await expect(statusOf(newestEmbed(page))).toHaveText(
		/Previews are offline in this test run\.\s*Retry/,
	);
	await expectFile(context, "auto-previews.offline.mdx");
	await withStub(page, { delayMs: 15_000 }, async () => {
		await pasteAs(context, youtube(SLOW), "Embed");
		await expect(statusOf(newestEmbed(page))).toHaveText("Fetching preview…");
		await context.caretAt(LAST);
		await page.keyboard.type(" Typed while fetching.");
		await expectFile(context, "auto-previews.slow.mdx");
		await expect(statusOf(newestEmbed(page))).toHaveText("Fetching preview…");
	});
	expect(errors, "console errors and page errors").toEqual([]);
};

export const sameUrlOnce = async (context: ContractContext) => {
	const { page } = context;
	await fresh(youtubeFiles(TWICE));
	await withStub(page, { delayMs: 1500 }, async (stub) => {
		await pasteAs(context, youtube(TWICE), "Embed");
		await pasteAs(context, youtube(TWICE), "Embed");
		await expectFile(context, "auto-previews.twice.mdx");
		for (const video of await block(page, "Embed").all())
			await expectFetched(video, `Stub video ${TWICE}`);
		await quiet(page);
		await expect.poll(() => count(stub, "www.youtube.com/oembed")).toBe(1);
	});
};
