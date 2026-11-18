import { expect } from "@playwright/test";
import { blockHandle, settleFrames } from "../../helpers/editor";
import { caretAt } from "../../helpers/contract-page";
import type { ContractContext } from "../../helpers/contract-types";
import { press, pressKeys } from "../keys";
import { enterBlockMode, texts } from "../block-selection/page";
import { openRealPost } from "../../helpers/real-post";
import {
	FIRST,
	GRIP,
	PALETTE,
	SECOND,
	THIRD,
	blockPos,
	grip,
	gripOpen,
	handlePos,
	hoverOn,
	layoutAt,
	pointAtStart,
} from "./page";

export const shiftKeeps = async ({ page }: ContractContext) => {
	await hoverOn(page, SECOND);
	for (const key of ["Shift", "Meta", "Alt"]) {
		await page.keyboard.down(key);
		await settleFrames(page);
		await expect(blockHandle(page)).toBeVisible();
		await page.keyboard.up(key);
	}
	expect(await handlePos(page)).toBe(String(await blockPos(page, SECOND)));
};

export const typingHides = async ({ page }: ContractContext) => {
	await caretAt(page, SECOND);
	const { x, y } = await pointAtStart(page, SECOND);
	await page.mouse.move(x, y);
	await expect(blockHandle(page)).toBeVisible();
	await page.keyboard.type("a");
	await expect(blockHandle(page)).toBeHidden();
	await page.mouse.move(x + 2, y + 1);
	await settleFrames(page);
	await expect(blockHandle(page)).toBeHidden();
	await page.mouse.move(x + 6, y);
	await expect(blockHandle(page)).toBeVisible();
};

export const slashOpensPalette = async ({ page }: ContractContext) => {
	await caretAt(page, SECOND);
	await page.keyboard.press("Escape");
	await press(page, "block.insertBelow");
	await expect(page.locator(PALETTE)).toBeVisible();
	await gripOpen(page);
	expect(await handlePos(page)).toBe(String(await blockPos(page, SECOND)));
	await page.keyboard.press("Escape");
	await expect(page.locator(PALETTE)).toBeHidden();
	expect((await texts(page)).length).toBe(1);
};

export const modSlashOpensMenu = async ({ page }: ContractContext) => {
	await caretAt(page, SECOND);
	await page.keyboard.press("Escape");
	await pressKeys(page, "Mod-/");
	const menu = page.getByRole("menu", { name: "Block actions" });
	await expect(menu).toBeVisible();
	await gripOpen(page);
	await page.keyboard.press("Escape");
	await expect(menu).toBeHidden();
	await expect(grip(page)).toHaveAttribute("aria-expanded", "false");
};

export const shiftClickThree = async ({ page }: ContractContext) => {
	await enterBlockMode(page, FIRST);
	await hoverOn(page, THIRD);
	const box = (await grip(page).boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.keyboard.down("Shift");
	await page.mouse.down();
	await page.mouse.up();
	await page.keyboard.up("Shift");
	await settleFrames(page);
	expect(await texts(page)).toHaveLength(3);
	await expect(page.getByRole("menu", { name: "Block actions" })).toHaveCount(
		0,
	);
};

export const wheelMoves = async ({ page }: ContractContext) => {
	await page.setViewportSize({ width: 720, height: 400 });
	await hoverOn(page, FIRST);
	const point = await pointAtStart(page, FIRST);
	const before = await handlePos(page);
	const scrolled = await page.evaluate(() => window.scrollY);
	await page.mouse.wheel(0, 300);
	await expect
		.poll(() => page.evaluate(() => window.scrollY))
		.toBeGreaterThan(scrolled + 200);
	const under = () =>
		page.evaluate(({ x, y }) => {
			const view = window.__postkit!.view;
			const at = view.posAtCoords({ left: x, top: y });
			if (!at) return null;
			const $pos = view.state.doc.resolve(at.pos);
			return $pos.depth ? String($pos.before(1)) : null;
		}, point);
	await expect.poll(under).not.toBeNull();
	await expect.poll(() => handlePos(page)).not.toBe(before);
	expect(await handlePos(page)).toBe(await under());
};

export const tabStays = async ({ page }: ContractContext) => {
	await enterBlockMode(page, SECOND);
	await press(page, "block.indent");
	await settleFrames(page);
	expect(
		await page.evaluate(() =>
			document.activeElement?.classList.contains("ProseMirror"),
		),
	).toBe(true);
	expect(await texts(page)).toHaveLength(1);
};

export const geometryFromModule = async ({ page }: ContractContext) => {
	for (const width of [720, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		await settleFrames(page);
		await hoverOn(page, SECOND);
		const layout = layoutAt(width);
		const box = (await page.locator(GRIP).boundingBox())!;
		const text = await page
			.locator(".postkit-content > p", { hasText: SECOND })
			.evaluate((p) => p.getBoundingClientRect().left);
		expect({ width, grip: Math.round(box.x), size: box.width, text }).toEqual({
			width,
			grip: layout.grip.from,
			size: layout.grip.to - layout.grip.from,
			text: layout.textX,
		});
		const [hitBox] = layout.hitBoxes;
		const edges = await page.locator(GRIP).evaluate((element, { from, to }) => {
			const own = element.getBoundingClientRect();
			const middle = own.top + own.height / 2;
			const reach = (to - from) / 2 - 0.5;
			return [
				[from + 0.5, middle],
				[to - 0.5, middle],
				[own.left + own.width / 2, middle - reach],
				[own.left + own.width / 2, middle + reach],
			].map(([x, y]) => element.contains(document.elementFromPoint(x, y)));
		}, hitBox);
		expect(edges, "every edge of the 32-px hit box reaches the grip").toEqual([
			true,
			true,
			true,
			true,
		]);
	}
};

export const panoramaBacking = async ({ page }: ContractContext) => {
	await openRealPost(page);
	const panorama = page
		.locator('.postkit-content [data-component="Panorama"]')
		.first();
	await panorama.scrollIntoViewIfNeeded();
	const box = (await panorama.boundingBox())!;
	await page.mouse.move(box.x + 40, box.y + 30);
	await page.mouse.move(box.x + 44, box.y + 34);
	await expect(grip(page)).toHaveAttribute("data-over-media", "");
	await expect
		.poll(() =>
			grip(page).evaluate((element) => {
				const probe = document.createElement("div");
				probe.style.background = "var(--background)";
				element.parentElement!.append(probe);
				const wanted = getComputedStyle(probe).backgroundColor;
				probe.remove();
				return getComputedStyle(element).backgroundColor === wanted;
			}),
		)
		.toBe(true);
};
