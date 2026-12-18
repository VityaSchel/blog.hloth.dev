import { expect, test } from "@playwright/test";
import path from "node:path";
import { frontendRoot } from "../helpers/paths";
import {
	openEditor,
	resetFixture,
	waitForRenders,
	waitForSaved,
} from "../helpers/editor";
import { dropTransfer } from "../helpers/media";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";
import { second } from "../helpers/surfaces";
import { mockMedia, ok } from "../helpers/upload-mock";
import { uploadCard } from "../helpers/upload";

test.use({ deviceScaleFactor: 2 });
test.describe.configure({ timeout: 120_000 });

const png = path.join(frontendRoot, "public/favicon-96x96.png");

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await waitForRenders(page);
});

test.afterEach(({ page }) => resetFixture(page));

test("the author keeps typing while a file converts", async ({ page }) => {
	const media = await mockMedia(page);
	await dropTransfer(page, second(page), png, "photo.png");
	await expect(uploadCard(page, "photo.png")).toBeVisible();
	await typeAtFixtureEnd(page, " meanwhile");
	await expect(page.locator(".postkit-content")).toContainText("meanwhile");
	media.respond(ok("deadbeef"));
	await expect(uploadCard(page, "photo.png")).toHaveCount(0);
	await waitForSaved(page);
	await waitForDisk(
		(source) =>
			source.includes("meanwhile") &&
			/Second paragraph[\s\S]*<Image src=\{banner\} alt="" \/>|<Image src=\{banner\} alt="" \/>\s*\n\nSecond paragraph/.test(
				source,
			),
	);
});
