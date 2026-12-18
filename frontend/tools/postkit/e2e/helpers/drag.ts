import { expect, type Locator, type Page } from "@playwright/test";
import { blockHandle, settleFrames } from "./editor";
import type { Point } from "./components";

export type Box = { x: number; y: number; width: number; height: number };
type Line = {
	left: number;
	right: number;
	top: number;
	bottom: number;
	x: number;
	y: number;
};

export const DRAG_SENTINEL = "Drag fixture";

export const posOf = async (target: Locator) => (await rangeOf(target)).from;

const handlePos = (page: Page) =>
	blockHandle(page)
		.getAttribute("data-postkit-handle", { timeout: 500 })
		.then(Number)
		.catch(() => -1);

export const grabHandle = async (page: Page, target: Locator) => {
	await target.scrollIntoViewIfNeeded();
	const pos = await posOf(target);
	expect(pos).toBeGreaterThanOrEqual(0);
	const edge = await page
		.locator(".postkit-content")
		.evaluate((element) => element.getBoundingClientRect().left);
	const spots = [
		{ x: 12, y: 6 },
		{ x: -20, y: 10 },
		{ x: 4, y: 2 },
		{ x: -40, y: 12 },
		{ x: null, y: 10 },
	];
	const seen: number[] = [];
	for (const spot of spots) {
		const box = (await target.boundingBox())!;
		const x = spot.x === null ? edge - 20 : box.x + spot.x;
		await page.mouse.move(x, box.y + spot.y, { steps: 2 });
		await settleFrames(page);
		seen.push(await handlePos(page));
		if (seen.at(-1) === pos)
			return (await page
				.getByRole("button", { name: "Block actions" })
				.boundingBox())!;
	}
	throw new Error(`no handle for block at ${pos}, saw ${seen.join(", ")}`);
};

const dropLine = (page: Page) =>
	page.evaluate(() => {
		const line = document.querySelector(".postkit-drop-line");
		if (!line) return null;
		const box = line.getBoundingClientRect();
		return {
			left: box.left,
			right: box.right,
			top: box.top,
			bottom: box.bottom,
			x: box.left + box.width / 2,
			y: box.top + box.height / 2,
		};
	});

type DragOptions = {
	cancel?: boolean;
	inspect?: (line: Line | null) => Promise<void>;
};

export const liftGrip = async (page: Page, grip: Box) => {
	await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
	await page.mouse.down();
	const at = { x: grip.x + 10, y: grip.y + 6 };
	await page.mouse.move(at.x, at.y, { steps: 4 });
	return at;
};

export const dragBlock = async (
	page: Page,
	target: Locator,
	to: Point | (() => Promise<Point>),
	options: DragOptions = {},
) => {
	await liftGrip(page, await grabHandle(page, target));
	const point = typeof to === "function" ? await to() : to;
	await page.mouse.move(point.x, point.y, { steps: 12 });
	await page.mouse.move(point.x, point.y + 0.5);
	await settleFrames(page);
	const line = await dropLine(page);
	await options.inspect?.(line);
	if (options.cancel) await page.keyboard.press("Escape");
	const cancelled = options.cancel ? await dropLine(page) : null;
	await page.mouse.up();
	await settleFrames(page);
	return { line, cancelled };
};

export const centerOf = async (target: Locator): Promise<Point> => {
	await target.scrollIntoViewIfNeeded();
	const box = (await target.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

export type LineTarget = {
	host: number | null;
	index: number;
	kind: string;
	before: string;
	adjacent: boolean;
};

export const lineTarget = (page: Page, source: number) =>
	page.evaluate((from): LineTarget | null => {
		const line = document.querySelector<HTMLElement>(".postkit-drop-line");
		if (!line) return null;
		const { doc } = window.__postkit!.view.state;
		const { dropKind: kind = "", dropHost, dropIndex } = line.dataset;
		const host = dropHost === "doc" ? null : Number(dropHost);
		const parent = host === null ? doc : doc.nodeAt(host);
		if (!parent) return null;
		const index = Number(dropIndex);
		const previous =
			kind === "child" ? parent.firstChild : parent.maybeChild(index - 1);
		const $source = doc.resolve(from);
		const sameParent = ($source.depth === 0 ? null : $source.before()) === host;
		const at = $source.index();
		return {
			host,
			index,
			kind,
			before: previous?.textContent.replace(/\s+/g, " ").trim() ?? "",
			adjacent:
				kind === "sibling" && sameParent && (index === at || index === at + 1),
		};
	}, source);

export const rangeOf = (target: Locator) =>
	target.evaluate((element) => {
		const view = window.__postkit!.view;
		let range = { from: -1, to: -1 };
		view.state.doc.descendants((node, pos) => {
			if (range.from < 0 && view.nodeDOM(pos) === element)
				range = { from: pos, to: pos + node.nodeSize };
			return range.from < 0;
		});
		return range;
	});

export const dragTracked = async (
	page: Page,
	target: Locator,
	to: () => Promise<Point>,
) => {
	const from = await posOf(target);
	let shown: LineTarget | null = null;
	const inspect = async () => void (shown = await lineTarget(page, from));
	const { line } = await dragBlock(page, target, to, { inspect });
	return { line, shown: shown as LineTarget | null };
};
