import { expect, type Page } from "@playwright/test";
import { caretToLineEnd, placeCaret, snapshot, waitForSaved } from "./editor";
import { readFixture } from "./server";
import { fox } from "./surfaces";

export const waitForDisk = async (
	predicate: (source: string) => boolean,
	timeoutMs = 20_000,
) => {
	const started = Date.now();
	while (Date.now() - started < timeoutMs) {
		const source = await readFixture();
		if (predicate(source)) return source;
		await new Promise((r) => setTimeout(r, 150));
	}
	throw new Error("fixture on disk did not reach the expected state");
};

export const typeAtFixtureEnd = async (page: Page, text: string) => {
	await placeCaret(page, fox(page));
	await caretToLineEnd(page);
	await page.keyboard.type(text);
};

export const waitForHeaderSave = async (
	page: Page,
	predicate: (source: string) => boolean,
) => {
	const started = async () =>
		(await snapshot(page)).headerPending > 0 || predicate(await readFixture());
	await expect.poll(started, { timeout: 5_000 }).toBe(true);
	await waitForSaved(page);
	await expect(page.getByText("Couldn't save the header")).toHaveCount(0);
	return waitForDisk(predicate);
};
