import { expect, test } from "@playwright/test";
import { snapshot } from "../helpers/editor";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";
import { useFixture } from "../helpers/fixture";
import { docText } from "../helpers/settle";

const post = useFixture();

test.describe.configure({ mode: "parallel" });

test.beforeEach(() => post.reset());

test.afterEach(({ page }) => post.reset(page));

test("7 · leaving with unsaved changes prompts, and dismissing keeps the page", async ({
	page,
}) => {
	await post.open(page);
	await typeAtFixtureEnd(page, " Unsaved words.");
	const dialog = page.waitForEvent("dialog");
	void page.evaluate(() => location.reload()).catch(() => undefined);
	const seen = await dialog;
	expect(seen.type()).toBe("beforeunload");
	await seen.dismiss();
	await expect(page.locator(".postkit-content")).toContainText(
		"Unsaved words.",
	);
});

test("7 · keystrokes typed right before a reload reach the disk", async ({
	page,
}) => {
	await post.open(page);
	await typeAtFixtureEnd(page, " Last second.");
	await expect.poll(() => docText(page)).toContain("Last second.");
	page.once("dialog", (dialog) => void dialog.accept());
	await page.reload();
	await waitForDisk((source) => source.includes("Last second."));
	await post.open(page);
	await expect(page.locator(".postkit-content")).toContainText("Last second.");
});

test("7 · Mod-S flushes immediately", async ({ page }) => {
	await post.open(page);
	await typeAtFixtureEnd(page, " Saved by shortcut.");
	await page.locator(".postkit-content").evaluate((element) =>
		element.dispatchEvent(
			new KeyboardEvent("keydown", {
				key: "s",
				code: "KeyS",
				metaKey: true,
				bubbles: true,
				cancelable: true,
			}),
		),
	);
	await expect
		.poll(async () => (await snapshot(page)).dirty, { timeout: 1500 })
		.toBe(false);
	expect(await post.readDisk()).toContain("Saved by shortcut.");
});

test("7 · a clean editor does not prompt on leave", async ({ page }) => {
	await post.open(page);
	let prompted = false;
	page.on("dialog", (dialog) => {
		prompted = true;
		void dialog.accept();
	});
	await page.reload();
	await post.open(page);
	expect(prompted).toBe(false);
});
