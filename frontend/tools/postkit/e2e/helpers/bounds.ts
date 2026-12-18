import { expect, type Locator, type Page } from "@playwright/test";
import { syncSelection } from "./editor";
import { escape, viewFocused } from "./surfaces";

export const BOTTOM_GAP = 80;
const TOP_GAP = 24;

export const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

export const firstLine = (target: Locator) =>
	target.evaluate((element) => {
		const range = document.createRange();
		range.selectNodeContents(element);
		const [line] = Array.from(range.getClientRects());
		return {
			left: line.left,
			top: line.top,
			width: line.width,
			height: line.height,
		};
	});

export const parkNearBottom = async (target: Locator) => {
	await target.scrollIntoViewIfNeeded();
	await target.evaluate(
		(element, gap) =>
			window.scrollBy(
				0,
				Math.floor(
					element.getBoundingClientRect().bottom - (window.innerHeight - gap),
				),
			),
		BOTTOM_GAP,
	);
	const gap = await target.evaluate(
		(element) => window.innerHeight - element.getBoundingClientRect().bottom,
	);
	expect(gap).toBeGreaterThanOrEqual(0);
	expect(gap).toBeLessThanOrEqual(BOTTOM_GAP);
	return gap;
};

export const parkNearTop = async (target: Locator) => {
	await target.scrollIntoViewIfNeeded();
	await target.evaluate(
		(element, gap) =>
			window.scrollBy(0, element.getBoundingClientRect().top - gap),
		TOP_GAP,
	);
	return target.evaluate((element) => element.getBoundingClientRect().top);
};

export const clickVisible = async (page: Page, target: Locator) => {
	const box = (await target.boundingBox())!;
	const height = await page.evaluate(() => window.innerHeight);
	const top = Math.max(box.y, 0);
	const bottom = Math.min(box.y + box.height, height);
	await page.mouse.click(
		box.x + Math.min(box.width / 2, 40),
		(top + bottom) / 2,
	);
};

export const selectOnFirstLine = async (
	page: Page,
	target: Locator,
	from: number,
	to: number,
) => {
	const line = await firstLine(target);
	const y = line.top + line.height / 2;
	await page.mouse.move(line.left + line.width * from, y);
	await page.mouse.down();
	await page.mouse.move(line.left + line.width * to, y, { steps: 8 });
	await page.mouse.up();
	await syncSelection(page);
};

export const expectContained = async (surface: Locator, label: string) => {
	const report = await surface.evaluate((element) => {
		const box = element.getBoundingClientRect();
		const inset = 5;
		const corners: [number, number][] = [
			[box.left + inset, box.top + inset],
			[box.right - inset, box.top + inset],
			[box.left + inset, box.bottom - inset],
			[box.right - inset, box.bottom - inset],
		];
		return {
			rect: [box.left, box.top, box.right, box.bottom].map(Math.round),
			viewport: [window.innerWidth, window.innerHeight],
			inside:
				box.left >= -1 &&
				box.top >= -1 &&
				box.right <= window.innerWidth + 1 &&
				box.bottom <= window.innerHeight + 1,
			hits: corners.map(([x, y]) => {
				const hit = document.elementFromPoint(x, y);
				return Boolean(hit && (hit === element || element.contains(hit)));
			}),
		};
	});
	expect({ label, ...report }).toEqual({
		label,
		rect: report.rect,
		viewport: report.viewport,
		inside: true,
		hits: [true, true, true, true],
	});
};

export const expectKeepsPlace = async (
	page: Page,
	label: string,
	open: () => Promise<unknown>,
	surface: Locator,
) => {
	const before = await scrollY(page);
	await open();
	await expect(surface).toBeVisible();
	expect({ label, scrollY: await scrollY(page) }).toEqual({
		label,
		scrollY: before,
	});
	await escape(page, surface);
	expect({
		label,
		scrollY: await scrollY(page),
		focused: await viewFocused(page),
	}).toEqual({ label, scrollY: before, focused: true });
};
