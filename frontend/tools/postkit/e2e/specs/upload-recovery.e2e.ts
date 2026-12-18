import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import {
	caretToLineEnd,
	openEditor,
	placeCaret,
	resetFixture,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { dropTransfer } from "../helpers/media";
import { waitForDisk } from "../helpers/disk";
import { second } from "../helpers/surfaces";
import { shootStates } from "../helpers/upload-shots";
import {
	figures,
	mediaResponse,
	toastBox,
	toastText,
	uploadCard,
} from "../helpers/upload";
import { makeUploads } from "../helpers/upload-real";
import { holdMediaQueue } from "../helpers/media-lock";
import { holdMediaPosts, scrollCardsAway } from "../helpers/upload-offscreen";

holdMediaQueue();

test.use({ deviceScaleFactor: 2, viewport: { width: 720, height: 900 } });
test.describe.configure({ timeout: 180_000 });

const DAMAGED =
	"This file couldn't be read. It looks damaged or cut short. Export it again and add the new copy.";

let files: Awaited<ReturnType<typeof makeUploads>>;

test.beforeAll(async () => {
	files = await makeUploads();
});

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
});

test.afterEach(({ page }) => resetFixture(page));

const status = (card: ReturnType<typeof uploadCard>) =>
	card.locator("[data-upload-status]");

const LONG = `${"cut-short-".repeat(29)}image1.png`;

const failures = [
	{
		label: "a damaged video container",
		file: () => files.container,
		name: "container.heic",
	},
	{
		label: "a cut-short PNG with a 300-character name",
		file: () => files.cut,
		name: LONG,
	},
];

for (const failure of failures)
	test(`${failure.label} says it is damaged, offers no retry, and the toast shows the card`, async ({
		page,
	}) => {
		const response = mediaResponse(page);
		const release = await holdMediaPosts(page);
		await dropTransfer(page, second(page), failure.file(), failure.name);
		const card = uploadCard(page, failure.name);
		await expect(card).toBeVisible();
		await scrollCardsAway(page);
		release();
		const result = await response;
		expect(result).toMatchObject({ status: "error", retry: false });
		await expect(status(card)).toHaveText(DAMAGED);
		await expect(card.getByRole("button", { name: "Retry" })).toHaveCount(0);
		const toast = toastText(page);
		await expect(toast.locator("[data-description]")).toHaveText(DAMAGED);
		const box = await toastBox(toast);
		expect(box.left).toBeGreaterThanOrEqual(8);
		expect(box.right).toBeLessThanOrEqual(712);
		expect(box.reasonShown).toBe(true);
		await toast.getByRole("button", { name: "Show" }).click();
		await expect(card).toBeInViewport();
		await expect(card).toBeFocused();
		await shootStates(page, `damaged-${failure.name.length}`, card);
	});

test("a file waiting for a free upload slot says it is waiting", async ({
	page,
}) => {
	for (const name of ["one.png", "two.png", "three.png"])
		await dropTransfer(page, second(page), files.large, name);
	const third = uploadCard(page, "three.png");
	await expect(third).toHaveAttribute("data-upload-phase", "waiting");
	await expect(status(third)).toHaveText("Waiting · 2 ahead");
	await expect(third).not.toContainText("Uploading");
	await expect(third).toHaveAttribute(
		"data-upload-phase",
		/uploading|queued|probing|converting|finishing/,
		{
			timeout: 120_000,
		},
	);
	await expect(page.locator("[data-upload-slot]")).toHaveCount(0, {
		timeout: 150_000,
	});
});

test("a real Meta+V of an image on the clipboard uploads it", async ({
	page,
	context,
	browserName,
}) => {
	test.skip(
		browserName === "firefox",
		"headless Firefox delivers a native paste event with zero files, so only Chromium can script an image paste",
	);
	if (browserName === "chromium")
		await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	const png = (await readFile(files.small)).toString("base64");
	await page.evaluate(async (data) => {
		const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
		const blob = new Blob([bytes], { type: "image/png" });
		await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
	}, png);
	const before = await figures(page).count();
	await placeCaret(page, second(page));
	await caretToLineEnd(page);
	const response = mediaResponse(page);
	await page.keyboard.press(
		`${process.platform === "darwin" ? "Meta" : "Control"}+v`,
	);
	await expect(page.locator("[data-upload-slot]")).toHaveCount(1);
	const result = await response;
	if (result.status !== "ok") throw new Error(result.message);
	await expect(figures(page)).toHaveCount(before + 1);
	await waitForSaved(page);
	await waitForDisk(
		(source) => source.includes(`./${result.files[0]}"`),
		15_000,
	);
});
