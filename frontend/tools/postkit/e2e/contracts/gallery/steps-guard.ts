import { expect, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import { settleFrames } from "../../helpers/editor";
import { AFTER, BEFORE, items, placed, selectionType } from "./page";

const ALLOWED = new Set(["node:gallery", "node:image"]);

const insideAnItem = (page: Page) =>
	page.evaluate(() => {
		const { $from } = window.__postkit!.view.state.selection;
		for (let depth = $from.depth; depth > 0; depth -= 1)
			if ($from.node(depth).type.name === "gallery") return $from.depth > depth;
		return false;
	});

const expectOutside = async (page: Page, how: string) => {
	await settleFrames(page);
	const type = await selectionType(page);
	if (!ALLOWED.has(type)) expect(type, how).toBe("text");
	expect(await insideAnItem(page), `${how}: nothing is inside an item`).toBe(
		false,
	);
};

export const nothingLandsInside = async ({
	page,
	readDisk,
	before,
}: ContractContext) => {
	await placed(page);
	const count = await items(page).count();
	for (let index = 0; index < count; index += 1)
		for (const at of [0.02, 0.5, 0.98]) {
			await page.locator(".postkit-content > p", { hasText: BEFORE }).click();
			const box = (await items(page).nth(index).boundingBox())!;
			await page.mouse.click(box.x + box.width * at, box.y + box.height * at);
			await expectOutside(page, `item ${index} clicked at ${at}`);
		}
	for (const [text, key] of [
		[BEFORE, "ArrowDown"],
		[BEFORE, "ArrowRight"],
		[AFTER, "ArrowUp"],
		[AFTER, "ArrowLeft"],
	]) {
		const paragraph = page.locator(".postkit-content > p", { hasText: text });
		await paragraph.click();
		await page.keyboard.press(text === BEFORE ? "End" : "Home");
		await page.keyboard.press(key);
		await expectOutside(page, `${key} from “${text}”`);
	}
	const forced = await page.evaluate(() => {
		const { view } = window.__postkit!;
		let first = -1;
		view.state.doc.descendants((node, pos) => {
			if (node.type.name === "gallery" && first < 0) first = pos + 1;
			return first < 0;
		});
		const { paragraph } = view.state.schema.nodes;
		const doc = view.state.doc;
		view.dispatch(view.state.tr.insert(first + 1, paragraph.create()));
		return view.state.doc.eq(doc);
	});
	expect(forced, "a block inserted into an item is refused").toBe(true);
	expect(await readDisk(), "no bytes changed").toBe(before);
};

const atRest = (page: Page) =>
	page.evaluate((selector) => {
		const gallery = document.querySelector(selector)!;
		const album = gallery.querySelector(".gallery-album")!;
		const cells = gallery.querySelectorAll<HTMLElement>("[data-postkit-cell]");
		const painted = [...cells].filter((cell) => {
			const style = getComputedStyle(cell);
			const after = getComputedStyle(cell, "::after").content;
			return (
				cell.childElementCount > 0 ||
				style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
				style.boxShadow !== "none" ||
				style.outlineStyle !== "none" ||
				style.borderTopWidth !== "0px" ||
				(after !== "none" && after !== "normal")
			);
		});
		const slot = gallery.querySelector("[data-postkit-slot]")!;
		return {
			inside: album.querySelectorAll(
				"[data-postkit-handle], [data-split-offer], [data-upload-slot], .postkit-chrome, .postkit-component",
			).length,
			painted: painted.length,
			slot: slot.getBoundingClientRect().height,
		};
	}, '.postkit-content > [data-component="Gallery"]');

export const gridStaysTheSite = async ({ page }: ContractContext) => {
	await placed(page);
	await page.mouse.move(1, 1);
	const site = { inside: 0, painted: 0, slot: 0 };
	expect(await atRest(page), "at rest").toEqual(site);
	await items(page).nth(1).hover();
	await settleFrames(page);
	expect(await atRest(page), "on hover").toEqual(site);
	await items(page).nth(1).click();
	await settleFrames(page);
	expect(await atRest(page), "one selected item draws its ring only").toEqual({
		...site,
		painted: 1,
	});
};

export const itemsLieOverTheirCells = async ({ page }: ContractContext) => {
	await placed(page);
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await settleFrames(page);
		await expect
			.poll(
				() =>
					page.evaluate((selector) => {
						const gallery = document.querySelector(selector)!;
						const pairs = [
							...gallery.querySelectorAll<HTMLElement>("[data-postkit-cell]"),
						].map((item) => {
							const at = item.dataset.postkitCell;
							const cell = gallery
								.querySelector(`[data-postkit-item="${at}"]`)!
								.closest(".gallery-cell")!;
							const [a, b] = [item, cell].map((element) =>
								element.getBoundingClientRect(),
							);
							return Math.max(
								Math.abs(a.left - b.left),
								Math.abs(a.top - b.top),
								Math.abs(a.width - b.width),
								Math.abs(a.height - b.height),
							);
						});
						return Math.max(...pairs);
					}, '.postkit-content > [data-component="Gallery"]'),
				{ message: `items cover their cells at ${width}` },
			)
			.toBeLessThanOrEqual(0.5);
	}
};
