import type { Locator, Page } from "@playwright/test";
import { componentSpecs } from "blog.hloth.dev-shared/src/component-specs";
import type { Point } from "./components";
import { hashAfterFrame, leaveComponent, undoTypedAfter } from "./typed-after";

const INLINE_ROOT = ".postkit-content .postkit-component-inline";

const blockCapable = componentSpecs
	.filter((spec) => !spec.inline)
	.map((spec) => `[data-component="${spec.name}"]`)
	.join(", ");

export const inlineBlockRoots = (page: Page) =>
	page.locator(`${INLINE_ROOT}:is(${blockCapable})`);

export const blockRoots = (page: Page) =>
	page.locator(
		`.postkit-content .postkit-component[data-component]:not(.is-blank), ${INLINE_ROOT}:is(${blockCapable})`,
	);

type Plan = {
	edges: boolean;
	inset: number;
	depths: number[];
	corners: number[];
	fractions: number[];
	columns: number;
	rows: number;
};

const EDGES: Plan = {
	edges: true,
	inset: 4,
	depths: [0.3, 0.7, 2],
	corners: [6, 8],
	fractions: [0.1, 0.3, 0.5, 0.7, 0.9],
	columns: 0,
	rows: 0,
};

const INTERIOR: Plan = {
	...EDGES,
	edges: false,
	fractions: [0.02, 0.25, 0.5, 0.75, 0.98],
	columns: 10,
	rows: 6,
};

const spotsIn = (root: Locator, plan: Plan): Promise<Point[]> =>
	root.evaluate(
		(element, { edges, inset, depths, corners, fractions, columns, rows }) => {
			element.scrollIntoView({ block: "center" });
			const inline = element.matches(".postkit-component-inline");
			const slotSelector = inline
				? "[data-postkit-inline-slot]"
				: "[data-postkit-slot]";
			const owner = inline ? ".postkit-component-inline" : ".postkit-component";
			const slot =
				!inline && element.matches(slotSelector)
					? element
					: Array.from(element.querySelectorAll(slotSelector)).find(
							(node) => node.parentElement?.closest(owner) === element,
						);
			const frame = inline
				? (Array.from(element.children).find(
						(child) =>
							child !== slot && child.getBoundingClientRect().height > 0,
					) ?? element)
				: element;
			const box = frame.getBoundingClientRect();
			const along = (length: number) => [
				...corners.flatMap((corner) => [corner, length - corner]),
				...fractions.map((fraction) => length * fraction),
			];
			const edgeSpots = () => [
				...along(box.width).flatMap((dx) =>
					depths.flatMap((depth) => [
						{ x: box.left + dx, y: Math.ceil(box.top + depth) },
						{ x: box.left + dx, y: Math.floor(box.bottom - depth) },
					]),
				),
				...along(box.height).flatMap((dy) =>
					depths.flatMap((depth) => [
						{ x: Math.ceil(box.left + depth), y: box.top + dy },
						{ x: Math.floor(box.right - depth), y: box.top + dy },
					]),
				),
			];
			const inner = slot?.getBoundingClientRect() ?? null;
			const cells = (count: number) =>
				Array.from({ length: count }, (_, index) => (index + 0.5) / count);
			const interiorSpots = () => [
				...fractions.flatMap((fraction) =>
					[box.top + inset, box.top + box.height / 2, box.bottom - inset].map(
						(y) => ({ x: box.left + box.width * fraction, y }),
					),
				),
				...cells(columns).flatMap((dx) =>
					cells(rows).map((dy) => ({
						x: box.left + box.width * dx,
						y: box.top + box.height * dy,
					})),
				),
				...(inner
					? [
							{ x: inner.left + 24, y: inner.top - inset },
							{ x: inner.left + 24, y: inner.bottom + inset },
							{ x: inner.left - inset, y: inner.top + inner.height / 2 },
						]
					: []),
				...Array.from(element.querySelectorAll('[contenteditable="false"]'))
					.map((node) => node.getBoundingClientRect())
					.filter((rect) => rect.width > 8 && rect.height > 8)
					.map((rect) => ({ x: rect.left + 8, y: rect.top + rect.height / 2 })),
			];
			return (edges ? edgeSpots() : interiorSpots()).filter(({ x, y }) => {
				const hit = document.elementFromPoint(x, y);
				return (
					hit !== null &&
					hit.tagName !== "IFRAME" &&
					element.contains(hit) &&
					!slot?.contains(hit)
				);
			});
		},
		plan,
	);

export const uncovered = (root: Locator, spot: Point) =>
	root.evaluate((element, { x, y }) => {
		const hit = document.elementFromPoint(x, y);
		return hit !== null && element.contains(hit);
	}, spot);

export const edgeSpots = (root: Locator) => spotsIn(root, EDGES);

export const chromeSpots = (root: Locator) => spotsIn(root, INTERIOR);

const overlaid = (page: Page, { x, y }: Point) =>
	page.evaluate(
		([px, py]) =>
			Boolean(
				document
					.elementFromPoint(px, py)
					?.closest("[data-popover-content], [role=dialog], [role=menu]"),
			),
		[x, y] as const,
	);

export const typeOnSpots = async (page: Page, spots: Point[], hash: string) => {
	const edits: string[] = [];
	for (const spot of spots) {
		if (await overlaid(page, spot)) continue;
		await leaveComponent(page);
		await page.mouse.click(spot.x, spot.y);
		await page.keyboard.type("x");
		if ((await hashAfterFrame(page)) === hash) continue;
		if (await undoTypedAfter(page, "x", hash)) continue;
		edits.push(`${spot.x.toFixed(2)},${spot.y.toFixed(2)}`);
		await page.keyboard.press("ControlOrMeta+z");
		if ((await hashAfterFrame(page)) !== hash) break;
	}
	return edits;
};
