import { expect, test } from "@playwright/test";
import { copyFile } from "node:fs/promises";
import path from "node:path";
import { waitForRenders } from "../helpers/editor";
import { waitForDisk, waitForHeaderSave } from "../helpers/disk";
import { comparePng } from "../helpers/pixels";
import { useFixture } from "../helpers/fixture";
import { settleVisual } from "../helpers/settle";
import { ignoreContentReloads } from "../helpers/hmr";
import { armChooser } from "../helpers/file-chooser";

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

test("the title renders its leading emphasis and edits reach the frontmatter", async ({
	page,
}) => {
	const title = page.getByRole("heading", { level: 1 });
	await expect(title.locator("span.italic")).toHaveText("Fixture");
	await expect(title).not.toContainText("*");
	await title.click();
	await expect(title).toBeFocused();
	await page.keyboard.press(
		process.platform === "darwin" ? "Meta+ArrowDown" : "Control+End",
	);
	await page.keyboard.type(" v2");
	await expect(title).toContainText("for the editor v2");
	const source = await waitForHeaderSave(page, (text) =>
		text.includes('title: "*Fixture* post for the editor v2"'),
	);
	await expect(title).toContainText("for the editor v2");
	expect(source.split("\n")[1]).toBe(
		'title: "*Fixture* post for the editor v2"',
	);
});

test("the category badge is a select and read time is edited inline", async ({
	page,
}) => {
	await page.getByLabel("Category").click();
	await page.getByRole("option", { name: "Project", exact: true }).click();
	await expect(page.locator('[data-postkit="category"]')).toContainText(
		"Project",
	);
	await waitForDisk((text) => text.includes('category: "project"'));
	await page.getByRole("button", { name: "Edit read time" }).click();
	const readTime = page.getByLabel("Read time in minutes");
	await readTime.fill("7");
	await readTime.press("Tab");
	await expect(page.locator('[data-postkit="readTime"]')).toContainText(
		"min read",
	);
	const source = await waitForDisk((text) => text.includes("readTime: 7"));
	expect(source).not.toContain("locale:");
});

test("the excerpt is a link-preview card between the separator and the content", async ({
	page,
}) => {
	const card = page.locator("[data-postkit-excerpt]");
	await expect(card).toBeVisible();
	await expect(card).toContainText("Fixture post for the editor");
	await expect(card).toContainText("blog.hloth.dev");
	const order = await page.evaluate(() => {
		const following = (a: Element, b: Element) =>
			Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
		const hr = document.querySelector("article hr")!;
		const card = document.querySelector("[data-postkit-excerpt]")!;
		const content = document.querySelector(".postkit-content")!;
		return [following(hr, card), following(card, content)];
	});
	expect(order).toEqual([true, true]);
	const excerpt = page.getByLabel("Excerpt");
	await excerpt.fill("A fresh excerpt for previews.");
	await excerpt.press("Tab");
	await waitForDisk((text) =>
		text.includes('excerpt: "A fresh excerpt for previews."'),
	);
});

test("the banner alt and file are edited from the banner itself", async ({
	page,
}) => {
	await page.route("**/_editor/media", async (route) => {
		await copyFile(
			path.join(post.directory, "banner.avif"),
			path.join(post.directory, "c0ffee.avif"),
		);
		await route.fulfill({
			json: {
				status: "ok",
				files: ["c0ffee.avif"],
				identifiers: ["imgc0ffee"],
			},
		});
	});
	await page.getByRole("button", { name: "Banner settings" }).click();
	const alt = page.getByLabel("Banner alt text");
	await alt.fill("A better banner description");
	await alt.press("Tab");
	await waitForDisk((text) =>
		text.includes('bannerAlt: "A better banner description"'),
	);
	const { picked: chooser } = await armChooser(page);
	await page.getByRole("button", { name: "Replace" }).click();
	await (
		await chooser
	).setFiles({
		name: "new.png",
		mimeType: "image/png",
		buffer: Buffer.from("png"),
	});
	const source = await waitForDisk((text) =>
		text.includes('banner: "./c0ffee.avif"'),
	);
	expect(source).toContain('bannerAlt: "A better banner description"');
});

test("dates are picked from a calendar and the updated date can be added", async ({
	page,
}) => {
	const pick = async (trigger: string, label: string, day: string) => {
		await page.getByRole("button", { name: trigger }).click();
		const dialog = page.getByRole("dialog", { name: label, exact: true });
		await expect(dialog).toBeVisible();
		await dialog
			.locator("[data-bits-day]:not([data-outside-month])", {
				hasText: new RegExp(`^${day}$`),
			})
			.click();
		const time = dialog.getByLabel(`${label} time`);
		await expect(time).toBeEnabled();
		await time.fill("12:00");
		await time.press("Tab");
		await page.keyboard.press("Escape");
		await expect(dialog).toHaveCount(0);
	};
	await pick("Edit published at:", "Published at:", "4");
	await waitForDisk((text) =>
		/createdAt: "\d{4}-\d{2}-04T\d{2}:\d{2}:00\+00:00"/.test(text),
	);
	await pick("set a date", "Updated at:", "5");
	await waitForDisk((text) =>
		/updatedAt: "\d{4}-\d{2}-05T\d{2}:\d{2}:00\+00:00"/.test(text),
	);
});

test("the editable header matches the published header pixel for pixel", async ({
	page,
}) => {
	const region = () => page.locator("article > div").first();
	const settle = async () => {
		await expect(page.locator("article h1")).toBeVisible();
		await settleVisual(page);
	};
	await settle();
	const editable = await region().screenshot();
	await ignoreContentReloads(page);
	await page.goto(`/${post.slug}`);
	await settle();
	const published = await region().screenshot();
	const { differing, total, bounds, sizes } = await comparePng(
		editable,
		published,
	);
	expect(total).toBeGreaterThan(100_000);
	expect(
		differing / total,
		`differing pixels within ${JSON.stringify(bounds)} sizes ${sizes.join(" vs ")}`,
	).toBeLessThan(0.002);
});
