import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import type { ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import path from "node:path";
import {
	openEditor,
	resetFixture,
	snapshot,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { waitForDisk } from "../helpers/disk";
import { figures, mediaResponse, uploadVia } from "../helpers/upload";
import { makeUploads } from "../helpers/upload-real";
import { leaveComponent } from "../helpers/typed-after";
import { fixtureDirectory } from "../helpers/server";
import { restartServer } from "../helpers/server-restart";
import {
	brokenImages,
	countToasts,
	imageLoaded,
	renderTrashed,
	selectedNodes,
	shoot,
	toasts,
	trash,
	watchBrokenImages,
} from "../helpers/restart-undo";

test.use({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 2 });
test.describe.configure({ mode: "serial", timeout: 300_000 });

const SLOW_SAVE_MS = 2500;
let restarted: ChildProcess | undefined;

test.afterAll(async () => {
	restarted?.kill("SIGTERM");
	await rm(trash(), { recursive: true, force: true });
});

const defeatCache = async (page: Page) => {
	await page.route("**/_image**", (route) => route.continue());
	await page.route("**/_editor/save", async (route) => {
		await new Promise((resolve) => setTimeout(resolve, SLOW_SAVE_MS));
		await route.continue();
	});
	await watchBrokenImages(page);
};

const deleteRestartUndo = async (
	page: Page,
	context: BrowserContext,
	name: string,
	race: boolean,
) => {
	const { small } = await makeUploads();
	await openEditor(page);
	await waitForRenders(page);
	const original = await readdir(fixtureDirectory);
	const before = await figures(page).count();
	await countToasts(page);
	const response = mediaResponse(page);
	await uploadVia(page, "palette", small);
	const result = await response;
	if (result.status !== "ok") throw new Error(JSON.stringify(result));
	const [primary] = result.files;
	await expect(figures(page)).toHaveCount(before + 1);
	await waitForSaved(page);
	const uploadState = await waitForDisk((text) => text.includes(primary));
	await imageLoaded(page, primary);
	const postImages = await figures(page)
		.locator("img")
		.evaluateAll((images) =>
			images.map((img) => (img as HTMLImageElement).currentSrc),
		);
	const added = await readdir(fixtureDirectory);
	const uploaded = added.filter((entry) => !original.includes(entry));
	console.log(`uploaded ${uploaded.join(",")} toasts ${await toasts(page)}`);
	await leaveComponent(page);
	await figures(page)
		.filter({ has: page.locator(`img[src*="${primary.split(".")[0]}"]`) })
		.click();
	expect(await selectedNodes(page)).toMatchObject([{ type: "image" }]);
	await page.keyboard.press("Backspace");
	await waitForSaved(page);
	await waitForDisk((text) => !text.includes(primary));
	await expect(figures(page)).toHaveCount(before);
	const remaining = await readdir(fixtureDirectory);
	expect(uploaded.filter((entry) => remaining.includes(entry))).toEqual([]);
	expect(remaining.filter((entry) => !original.includes(entry))).toEqual([]);
	for (const entry of uploaded)
		expect(existsSync(path.join(trash(), entry))).toBe(true);
	expect(await toasts(page)).toBe(0);
	restarted = (await restartServer()).process;
	const saves: string[] = [];
	const early: string[] = [];
	const stem = primary.split(".")[0];
	page.on("response", async (reply) => {
		const { pathname } = new URL(reply.url());
		const address = decodeURIComponent(reply.url());
		if (pathname === "/_image" && reply.status() !== 200)
			console.log(`image ${reply.status()} ${address}`);
		if (address.includes(stem) && !address.includes("postkit-trash"))
			if (!saves.length) early.push(`${reply.status()} ${pathname}`);
		if (pathname === "/_editor/save")
			saves.push(((await reply.json()) as { status: string }).status);
	});
	const imported = new RegExp(String.raw`import (\w+) from "\./${primary}"`);
	await renderTrashed(page, imported.exec(uploadState)![1]);
	expect(await page.evaluate(() => Reflect.get(window, "restartTab"))).toBe(
		"kept",
	);
	if (race) {
		const cached = postImages.filter((src) => src.includes(primary));
		expect(cached.length).toBeGreaterThan(0);
		for (const src of cached)
			expect((await page.request.get(src)).status(), src).toBe(200);
		await defeatCache(page);
	}
	await page.keyboard.press("Meta+z");
	await waitForDisk((text) => text === uploadState, 20_000);
	await waitForSaved(page);
	console.log(`saves ${saves} ${JSON.stringify(await snapshot(page))}`);
	console.log(`before the save landed: ${early.join(", ") || "none"}`);
	expect(saves).toEqual(["saved"]);
	await expect(page.getByRole("alertdialog")).toHaveCount(0);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	for (const entry of uploaded)
		expect(existsSync(path.join(fixtureDirectory, entry))).toBe(true);
	await expect(figures(page)).toHaveCount(before + 1);
	await imageLoaded(page, primary);
	expect(await toasts(page)).toBe(0);
	if (race) {
		expect(early.filter((line) => !line.startsWith("200"))).toEqual([]);
		expect(await brokenImages(page)).toEqual([]);
	}
	const trashed = await page.request.get(`/@fs${path.join(trash(), primary)}`);
	expect(trashed.status()).toBe(200);
	await shoot(page, name);
	const fresh = await context.newPage();
	await openEditor(fresh);
	await waitForRenders(fresh);
	await expect(figures(fresh)).toHaveCount(before + 1);
	await imageLoaded(fresh, primary);
	await fresh.close();
	await resetFixture(page);
};

test("an image deleted before a dev-server restart comes back with ⌘Z in the same tab", async ({
	page,
	context,
	browserName,
}) => {
	await deleteRestartUndo(page, context, `after-undo-${browserName}`, false);
});

test("with the HTTP cache off and a slow save, the undone image never shows broken", async ({
	page,
	context,
	browserName,
}) => {
	await deleteRestartUndo(page, context, `race-${browserName}`, true);
});
