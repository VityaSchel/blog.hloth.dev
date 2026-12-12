import { expect, type Page } from "@playwright/test";
import { settleFrames } from "../../helpers/editor";
import { press } from "../keys";
import type { ContractContext } from "../run";
import type { AlbumKind } from "./source";
import { album, expectSource, itemsOf, picked } from "./page";
import { open } from "./actions";

type Box = { left: number; right: number; top: number; bottom: number };
type View = { x: number; y: number; clip: Box; items: Box[] };

const EDGE = 1;

const viewOf = async (page: Page, kind: AlbumKind): Promise<View> => {
	const items = await itemsOf(page, kind).evaluateAll((nodes) =>
		nodes.map((node) => node.getBoundingClientRect().toJSON() as Box),
	);
	const frame = await album(page, kind).evaluate((root) => {
		const rect = root.getBoundingClientRect();
		const inset = parseFloat(getComputedStyle(root).scrollPaddingInlineStart);
		const strip = root.scrollWidth > root.clientWidth;
		return {
			x: root.scrollLeft,
			y: window.scrollY,
			clip: {
				left: Math.max(0, strip ? rect.left + (inset || 0) : rect.left),
				right: Math.min(
					innerWidth,
					strip ? rect.left + root.clientWidth - (inset || 0) : rect.right,
				),
				top: Math.max(0, rect.top),
				bottom: innerHeight,
			},
		};
	});
	return { ...frame, items };
};

const whole = (item: Box, clip: Box) =>
	item.left >= clip.left - EDGE &&
	item.right <= clip.right + EDGE &&
	item.top >= clip.top - EDGE &&
	item.bottom <= clip.bottom + EDGE;

const wider = (item: Box, clip: Box) =>
	item.right - item.left > clip.right - clip.left + EDGE;

const shown = (view: View, index: number) => {
	const item = view.items[index];
	return wider(item, view.clip)
		? Math.abs(item.left - view.clip.left) <= EDGE
		: whole(item, view.clip);
};

const scroll = ({ x, y }: View) => ({ x: Math.round(x), y: Math.round(y) });

const pointAt = async (page: Page, kind: AlbumKind, index: number) => {
	const view = await viewOf(page, kind);
	const item = view.items[index];
	return {
		x: Math.max(item.left, view.clip.left) + 40,
		y: Math.max(item.top, view.clip.top) + 40,
	};
};

const startAtFirst = async (page: Page, kind: AlbumKind) => {
	await album(page, kind).evaluate((root) => {
		root.scrollLeft = 0;
		root.scrollIntoView({ block: "center" });
	});
	await settleFrames(page);
	const { x, y } = await pointAt(page, kind, 0);
	await page.mouse.click(x, y);
	await expect(itemsOf(page, kind).first()).toHaveClass(/is-selected/);
};

const settled = async (page: Page, kind: AlbumKind) => {
	await settleFrames(page);
	await settleFrames(page);
	return viewOf(page, kind);
};

const where = (page: Page, what: string) =>
	`${what} at ${page.viewportSize()!.width}`;

const expectKeyFollows = async (
	page: Page,
	kind: AlbumKind,
	id: "carousel.extendLeft" | "carousel.extendRight",
	head: number,
) => {
	const before = await viewOf(page, kind);
	await press(page, id);
	await expect(itemsOf(page, kind).nth(head)).toHaveClass(/is-picked/);
	const after = await settled(page, kind);
	const what = where(page, `${id} to item ${head + 1}`);
	if (shown(before, head))
		expect(scroll(after), `${what}: nothing scrolls, it was in view`).toEqual(
			scroll(before),
		);
	expect(shown(after, head), `${what}: item ${head + 1} is in view`).toBe(true);
};

const expectClickStays = async (
	page: Page,
	kind: AlbumKind,
	modifier: "Shift" | "ControlOrMeta",
) => {
	await startAtFirst(page, kind);
	const before = await viewOf(page, kind);
	const { x, y } = await pointAt(page, kind, 1);
	await page.keyboard.down(modifier);
	await page.mouse.click(x, y);
	await page.keyboard.up(modifier);
	await expect(picked(page, kind)).toHaveCount(2);
	const after = await settled(page, kind);
	expect(
		scroll(after),
		`${where(page, `${modifier}-click on item 2`)}: nothing scrolls`,
	).toEqual(scroll(before));
};

export const pickStaysInView =
	(kind: AlbumKind) => async (context: ContractContext) => {
		const variant = await open(context, kind);
		const { page } = variant;
		for (const width of [720, 1280]) {
			await page.setViewportSize({ width, height: 900 });
			await startAtFirst(page, kind);
			await expectKeyFollows(page, kind, "carousel.extendRight", 1);
			await expectKeyFollows(page, kind, "carousel.extendRight", 2);
			await expectKeyFollows(page, kind, "carousel.extendLeft", 1);
			await expectClickStays(page, kind, "ControlOrMeta");
			await expectClickStays(page, kind, "Shift");
		}
		await expectSource(variant, "picking writes nothing");
	};
