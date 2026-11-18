import { expect, test } from "@playwright/test";
import {
	openEditor,
	snapshot,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { writeFixture } from "../helpers/server";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";

test.afterEach(async () => {
	await writeFixture();
});

test("a second tab adopts what the first tab saved and keeps editing from there", async ({
	browser,
}) => {
	const [a, b] = await Promise.all([browser.newPage(), browser.newPage()]);
	await openEditor(a);
	await openEditor(b);
	await waitForRenders(b);
	await typeAtFixtureEnd(a, " from A");
	await waitForSaved(a);
	await expect(b.locator(".postkit-content")).toContainText("from A", {
		timeout: 10_000,
	});
	expect((await snapshot(b)).dirty).toBe(false);
	await typeAtFixtureEnd(b, " and B");
	await waitForSaved(b);
	const source = await waitForDisk((text) => text.includes("from A and B"));
	expect(source).toContain("along the river. from A and B");
	await expect(a.locator(".postkit-content")).toContainText("from A and B", {
		timeout: 10_000,
	});
	await Promise.all([a.close(), b.close()]);
});

test("a tab with unsaved edits is asked before another tab's save replaces them", async ({
	browser,
}) => {
	const [a, b] = await Promise.all([browser.newPage(), browser.newPage()]);
	await openEditor(a);
	await openEditor(b);
	await b.route("**/_editor/save", (route) => route.abort());
	await typeAtFixtureEnd(b, " pending in B");
	await typeAtFixtureEnd(a, " saved by A");
	await waitForSaved(a);
	await expect(b.getByRole("alertdialog")).toContainText("changed on disk", {
		timeout: 10_000,
	});
	await b.unroute("**/_editor/save");
	await b.getByRole("button", { name: "Load from disk" }).click();
	await expect(b.locator(".postkit-content")).toContainText("saved by A");
	await expect(b.locator(".postkit-content")).not.toContainText("pending in B");
	await Promise.all([a.close(), b.close()]);
});
