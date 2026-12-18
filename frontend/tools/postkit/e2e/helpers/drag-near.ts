import type { Locator, Page } from "@playwright/test";
import { dragBlock } from "./drag";
import type { Point } from "./components";
import { waitForSaved } from "./editor";

export type Edge = "top" | "bottom";

const edgeOf = async (target: Locator, edge: Edge): Promise<Point> => {
	await target.scrollIntoViewIfNeeded();
	const box = (await target.boundingBox())!;
	return {
		x: box.x + box.width / 2,
		y: edge === "top" ? box.y + 4 : box.y + box.height - 4,
	};
};

const sideOf = async (source: Locator, target: Locator) => {
	const element = await target.elementHandle();
	return source.evaluate((from, to) => {
		const view = window.__postkit!.view;
		const { doc } = view.state;
		const positionOf = (node: Node) => {
			let found = -1;
			doc.descendants((_child, pos) => {
				if (found < 0 && view.nodeDOM(pos) === node) found = pos;
				return found < 0;
			});
			return found >= 0 ? found : view.posAtDOM(node, 0);
		};
		const $source = doc.resolve(positionOf(from));
		const $target = doc.resolve(positionOf(to as Node));
		const depth = $source.depth;
		if ($target.depth < depth || $target.start(depth) !== $source.start(depth))
			return "elsewhere";
		const gap = $source.index(depth) - $target.index(depth);
		if (gap === -1) return "before";
		return gap === 1 ? "after" : `apart ${gap}`;
	}, element);
};

export const dropAtEdge = async (
	page: Page,
	source: Locator,
	target: Locator,
	edge: Edge,
) => {
	await waitForSaved(page);
	await dragBlock(page, source, () => edgeOf(target, edge));
	await waitForSaved(page);
	return sideOf(source, target);
};
