import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { settleFrames } from "../../helpers/editor";
import { ADD, menu, openBeside, reveal } from "./page";

const gripFacts = (page: Page) =>
	page.evaluate(() => {
		const handle = document.querySelector<HTMLElement>("[data-postkit-handle]");
		const image = document.querySelector(
			'.postkit-content > [data-component="Image"][data-side]',
		);
		const rect = handle?.getBoundingClientRect();
		if (!handle || !rect || !image) return null;
		const owner = window.__postkit!.view.nodeDOM(
			Number(handle.dataset.postkitHandle),
		);
		const hit = document.elementFromPoint(
			rect.left + rect.width / 2,
			rect.top + rect.height / 2,
		);
		return {
			ownsImage: owner === image,
			centerIsGrip: hit?.closest("[data-postkit-handle]") === handle,
			onImage: rect.left >= image.getBoundingClientRect().left,
		};
	});

const reachGrip = async (page: Page, from: { x: number; y: number }) => {
	const figure = await reveal(page);
	const box = (await figure.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await settleFrames(page);
	const grip = (await page.locator("[data-postkit-handle]").boundingBox())!;
	await page.mouse.move(from.x, from.y);
	await settleFrames(page);
	await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2, {
		steps: 10,
	});
	await settleFrames(page);
	return gripFacts(page);
};

export const leftGripReachable = async (context: ContractContext) => {
	const { page } = context;
	await openBeside(context, "left");
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		const box = (await (await reveal(page)).boundingBox())!;
		const starts = {
			"the text beside it": { x: box.x + box.width + 120, y: box.y + 10 },
			"the gutter": { x: box.x - 20, y: box.y + 20 },
		};
		for (const [name, from] of Object.entries(starts))
			expect(
				await reachGrip(page, from),
				`the left image's grip from ${name} at ${width}`,
			).toEqual({ ownsImage: true, centerIsGrip: true, onImage: true });
		await page.mouse.down();
		await page.mouse.up();
		await expect(menu(page)).toBeVisible();
		await expect(
			menu(page).getByRole("menuitem", { name: ADD, exact: true }),
		).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(menu(page)).toBeHidden();
	}
};
