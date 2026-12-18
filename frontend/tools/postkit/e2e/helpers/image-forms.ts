import { expect, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import { basePort, frontendRoot } from "./paths";
import { settleFrames, waitForRenders, waitForSaved } from "./editor";
import { readRealPost } from "./real-post";
import { openSubmenu } from "./surfaces";

export type FormName = "Image" | "Panorama" | "Carousel" | "Gallery";

export const FORM_LABELS: Record<FormName, string> = {
	Image: "Regular image",
	Panorama: "Full-bleed (Panorama)",
	Carousel: "Carousel",
	Gallery: "Gallery",
};

export const WIDTHS = [720, 1280, 1600];

export const shotDirectory = path.join(
	frontendRoot,
	"test-results",
	String(basePort()),
	"convert-shots",
);

export const editorBlocks = (page: Page, form: FormName) =>
	page.locator(`.postkit-content > [data-component="${form}"]`);

export const editorBlock = (page: Page, form: FormName, index = 0) =>
	editorBlocks(page, form).nth(index);

const handleWithin = (block: Locator) =>
	block.evaluate((element) => {
		const handle = document.querySelector<HTMLElement>("[data-postkit-handle]");
		const dom =
			handle &&
			window.__postkit!.view.nodeDOM(Number(handle.dataset.postkitHandle));
		return Boolean(dom && (dom === element || element.contains(dom)));
	});

export const openForms = async (page: Page, block: Locator) => {
	await waitForRenders(page);
	const inner = block.locator('[data-component="Image"]').first();
	const image = (await inner.count()) ? inner : block;
	await image.scrollIntoViewIfNeeded();
	await waitForRenders(page);
	await settleFrames(page);
	let step = 0;
	const aim = async () => {
		await block.evaluate((element) =>
			window.scrollBy(0, element.getBoundingClientRect().top - 120),
		);
		const box = (await image.boundingBox())!;
		step += 1;
		const top = Math.max(box.y, 0);
		const y = Math.min(top + 120, box.y + box.height / 2);
		const [x, at] =
			step % 2 ? [box.x + box.width / 2 + step, y] : [box.x + 16, top + 16];
		await page.mouse.move(x, at, { steps: 4 });
		await settleFrames(page);
		return handleWithin(block);
	};
	const actions = page.getByRole("button", { name: "Block actions" });
	for (let attempt = 0; ; attempt += 1) {
		await expect.poll(aim).toBe(true);
		await actions.click();
		await settleFrames(page);
		if ((await handleWithin(block)) || attempt === 3) break;
		await page.keyboard.press("Escape");
		await settleFrames(page);
	}
	expect(await handleWithin(block), "block menu opened on its block").toBe(
		true,
	);
	const submenu = await openSubmenu(page);
	await settleFrames(page);
	await expect(submenu).toBeVisible();
	return submenu;
};

export const formItem = (submenu: Locator, form: FormName) =>
	submenu.getByRole("menuitemradio", { name: FORM_LABELS[form], exact: true });

export const pickForm = async (page: Page, block: Locator, form: FormName) => {
	const submenu = await openForms(page, block);
	await formItem(submenu, form).click();
	await settleFrames(page);
	await waitForRenders(page);
};

export const expectFile = async (page: Page, expected: string) => {
	await waitForSaved(page);
	await expect.poll(readRealPost).toBe(expected);
};
