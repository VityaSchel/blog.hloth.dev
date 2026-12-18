import { expect, test } from "@playwright/test";
import {
	placeCaret,
	selectText,
	snapshot,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { realContentGuard, rootSlugs } from "../helpers/content-fingerprint";
import { e2eRoot } from "../helpers/paths";
import { dropFile, dragSelect, interceptUploads } from "../helpers/input";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";
import { metrics, perfSession } from "../helpers/perf";
import { fox, second } from "../helpers/surfaces";
import { useFixture } from "../helpers/fixture";

const post = useFixture();

test.describe.configure({ mode: "parallel" });

test.beforeEach(() => post.reset());

test.afterEach(async ({ page }) => {
	await post.reset(page);
});

test("editor loads the fixture as the real post page", async ({ page }) => {
	await post.open(page);
	await expect(page.locator("h1")).toContainText("post for the editor");
	await expect(page.locator(".postkit-content h2")).toHaveText(/First heading/);
	const state = await snapshot(page);
	expect(state.docSize).toBeGreaterThan(50);
});

test("Meta+B toggles bold through the keymap", async ({ page }) => {
	await post.open(page);
	await waitForRenders(page);
	const paragraph = fox(page);
	await selectText(page, paragraph);
	await page.keyboard.press("Meta+b");
	await expect(paragraph.locator("strong")).toHaveCount(1);
	await page.keyboard.press("Meta+b");
	await expect(paragraph.locator("strong")).toHaveCount(0);
});

test("dropped files are sent to the media endpoint", async ({ page }) => {
	await post.open(page);
	const seen = await interceptUploads(page);
	await dropFile(
		page,
		page.locator(".postkit-content p").first(),
		"dropped.png",
	);
	await expect.poll(() => seen).toEqual(["dropped.png"]);
});

test("mouse drag selects text", async ({ page }) => {
	await post.open(page);
	await dragSelect(page, second(page));
	const selected = await page.evaluate(
		() => window.getSelection()?.toString() ?? "",
	);
	expect(selected.startsWith("Second")).toBe(true);
	expect(selected.length).toBeGreaterThan(10);
});

test("performance metrics are reachable", async ({ page }) => {
	await post.open(page);
	const session = await perfSession(page);
	const values = await metrics(session);
	expect(values.Nodes).toBeGreaterThan(50);
	if (session.cdp) expect(values.JSHeapUsedSize).toBeGreaterThan(0);
});

test("the real content repository is never touched", async ({ page }) => {
	await post.open(page);
	await placeCaret(page, fox(page));
	await page.keyboard.type(" Touch.");
	await waitForSaved(page);
	await post.reset(page);
	const changes = await realContentGuard.changes(await rootSlugs([e2eRoot]));
	expect(changes.guarded).toEqual([]);
});

test("typing reaches the file on disk", async ({ page }) => {
	await post.open(page);
	await typeAtFixtureEnd(page, " Typed by the suite.");
	await waitForSaved(page);
	await waitForDisk((source) => source.includes("Typed by the suite."));
});
