import { expect, test } from "@playwright/test";
import { snapshot, waitForRenders, waitForSaved } from "../helpers/editor";
import { dropFile } from "../helpers/input";
import { typeAtFixtureEnd, waitForDisk } from "../helpers/disk";
import { appendParagraph, second } from "../helpers/surfaces";
import { useFixture } from "../helpers/fixture";
import { quiesce } from "../helpers/settle";

const post = useFixture();

test.describe.configure({ mode: "parallel" });

test.beforeEach(() => post.reset());

test.beforeEach(async ({ page }) => {
	await post.open(page);
	await waitForRenders(page);
});

test.afterEach(async ({ page }) => {
	await post.reset(page);
});

test("dragging an emoji neither moves it nor navigates", async ({ page }) => {
	let navigations = 0;
	page.on("framenavigated", (frame) => {
		if (frame === page.mainFrame()) navigations += 1;
	});
	page.on("request", (request) => {
		if (request.isNavigationRequest()) navigations += 1;
	});
	const emoji = page.locator('.postkit-content [data-component="Emoji"]');
	const box = (await emoji.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + 200, box.y - 400, { steps: 15 });
	await page.mouse.move(40, 40, { steps: 15 });
	await page.mouse.up();
	await quiesce(page);
	expect(navigations).toBe(0);
	await expect(emoji).toHaveCount(1);
	await expect(page.locator(".postkit-content p").last()).toContainText(
		"emoji at the end.",
	);
	expect((await snapshot(page)).dirty).toBe(false);
});

test("clicking an emoji targets it for replacement; clicking text clears the target", async ({
	page,
}) => {
	await page.locator('.postkit-content [data-component="Emoji"]').click();
	expect((await snapshot(page)).emoji).toEqual({
		pos: expect.any(Number),
		icon: "cool",
	});
	await page.locator(".postkit-content p").first().click();
	expect((await snapshot(page)).emoji).toBeNull();
});

test("a dropped file shows a placeholder where it will land and the asset replaces it", async ({
	page,
}) => {
	let release: () => void = () => {};
	const gate = new Promise<void>((resolve) => (release = resolve));
	await page.route("**/_editor/media", async (route) => {
		await gate;
		await route.fulfill({
			json: {
				status: "ok",
				files: ["deadbeef.avif"],
				identifiers: ["banner"],
			},
		});
	});
	const target = second(page);
	await dropFile(page, target, "photo.png");
	await expect(
		page.getByRole("region", { name: "Upload photo.png" }),
	).toBeVisible();
	await typeAtFixtureEnd(page, " meanwhile");
	release();
	await expect(
		page.getByRole("region", { name: "Upload photo.png" }),
	).toHaveCount(0);
	await expect(
		page.locator('.postkit-content figure[data-component="Image"]'),
	).toHaveCount(2);
	await waitForRenders(page);
	const order = await page
		.locator(".postkit-content > *")
		.evaluateAll((nodes) =>
			nodes.map(
				(node) =>
					`${node.tagName}${node.textContent?.includes("Second paragraph") ? "*" : ""}`,
			),
		);
	expect(order.slice(0, 4)).toEqual(["H2", "P", "FIGURE", "P*"]);
	await waitForSaved(page);
	await waitForDisk(
		(source) =>
			source.includes('<Image src={banner} alt="" />') &&
			source.includes("meanwhile"),
	);
});

test("the document always ends with an editable paragraph", async ({
	page,
}) => {
	await expect(page.locator(".postkit-content > :last-child")).toHaveJSProperty(
		"tagName",
		"P",
	);
	await appendParagraph(page);
	await page.keyboard.type("Extra line");
	await expect(page.locator(".postkit-content p").last()).toHaveText(
		"Extra line",
	);
	await page.keyboard.press("Meta+z");
	await page.keyboard.press("Meta+z");
	await expect(page.locator(".postkit-content > :last-child")).toHaveJSProperty(
		"tagName",
		"P",
	);
	await waitForSaved(page);
});
