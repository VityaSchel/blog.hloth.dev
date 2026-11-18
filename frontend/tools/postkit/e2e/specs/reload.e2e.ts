import { expect, test } from "@playwright/test";
import { openEditor, resetFixture, waitForSaved } from "../helpers/editor";
import { fixtureSlug, fixtureSource, writeFixture } from "../helpers/server";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";
import { syncContent } from "../helpers/content-sync";
import { watchContentEvents } from "../helpers/hmr";
import { quiesce } from "../helpers/settle";

test.beforeEach(async () => {
	await writeFixture();
});

test.afterEach(async ({ page }) => {
	await resetFixture(page);
});

test("9 · saving never reloads the editor page", async ({ page }) => {
	const events = watchContentEvents(page);
	await openEditor(page);
	let loads = 0;
	page.on("load", () => (loads += 1));
	const before = events.seen();
	await typeAtFixtureEnd(page, " No reload please.");
	await waitForSaved(page);
	await waitForDisk((source) => source.includes("No reload please."));
	await syncContent(fixtureSlug);
	await expect.poll(() => events.seen()).toBeGreaterThan(before);
	await quiesce(page);
	expect(loads).toBe(0);
	await expect(page.locator(".postkit-content")).toContainText(
		"No reload please.",
	);
});

test("9 · a normal post page still reloads when content changes", async ({
	page,
	context,
}) => {
	const reader = await context.newPage();
	await reader.goto(`/${fixtureSlug}`);
	await expect(reader.locator("h1")).toContainText("post for the editor");
	await openEditor(page);
	const reloaded = reader.waitForEvent("load", { timeout: 15_000 });
	await typeAtFixtureEnd(page, " Visible to readers.");
	await waitForSaved(page);
	await reloaded;
	await expect(reader.locator("article")).toContainText("Visible to readers.", {
		timeout: 15_000,
	});
});

test("9 · an external edit is adopted without a reload", async ({ page }) => {
	await openEditor(page);
	let loads = 0;
	page.on("load", () => (loads += 1));
	const edited = (await fixtureSource()).replace(
		"keeps running along the river.",
		"was edited in VS Code.",
	);
	await writeFixture(edited);
	await expect(page.locator(".postkit-content")).toContainText(
		"was edited in VS Code.",
		{ timeout: 8000 },
	);
	expect(loads).toBe(0);
});

test("the editor page runs without the client router", async ({ page }) => {
	await openEditor(page);
	await expect(
		page.locator('meta[name="astro-view-transitions-enabled"]'),
	).toHaveCount(0);
	await page.goto(`/${fixtureSlug}`);
	await expect(
		page.locator('meta[name="astro-view-transitions-enabled"]'),
	).toHaveCount(1);
});
