import type { Page } from "@playwright/test";
import { settleFrames, waitForRenders } from "./editor";
import { PAGE_ROOT } from "./visual-shots";

const settleImages = (target: Page) =>
	target.evaluate(async () => {
		const images = Array.from(document.images);
		for (const image of images) image.loading = "eager";
		const loaded = Promise.all(
			images.map(async (image) => {
				if (!image.complete)
					await new Promise((done) => {
						image.addEventListener("load", done, { once: true });
						image.addEventListener("error", done, { once: true });
					});
				await image.decode().catch(() => undefined);
			}),
		);
		await Promise.race([loaded, new Promise((done) => setTimeout(done, 8000))]);
	});

export const boxAt = async (target: Page, css: string, index: number) => {
	const element = target.locator(css).nth(index);
	await element.scrollIntoViewIfNeeded({ timeout: 20_000 });
	await settleImages(target);
	await settleFrames(target);
	return element.evaluate(
		(node) => {
			const rect = node.getBoundingClientRect();
			return {
				label: node.className,
				text: "",
				x: rect.left + window.scrollX,
				y: rect.top + window.scrollY,
				width: rect.width,
				height: rect.height,
				editorOnly: false,
			};
		},
		undefined,
		{ timeout: 20_000 },
	);
};

export const hideFloating = (target: Page) =>
	target.evaluate((root) => {
		const content = document.querySelector(root);
		for (const element of Array.from(document.body.querySelectorAll("*"))) {
			if (content?.contains(element) || element.contains(content)) continue;
			const { position } = getComputedStyle(element);
			if (position === "fixed" || position === "sticky")
				(element as HTMLElement).style.visibility = "hidden";
		}
	}, PAGE_ROOT);

export const settledBox = async (
	page: Page,
	css: string,
	index: number,
	editor = true,
) => {
	let box = await boxAt(page, css, index);
	for (let attempt = 0; attempt < 6; attempt += 1) {
		if (editor) await waitForRenders(page);
		const next = await boxAt(page, css, index);
		if (next.y === box.y && next.height === box.height) return next;
		box = next;
	}
	return box;
};
