import type { Locator, Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { grabHandle, liftGrip, posOf } from "./drag";

type ShownCheck = {
	mode: string;
	host: string;
	hostType: string;
	index: number;
	ok: boolean;
};

const shownCheck = (page: Page, source: number) =>
	page.evaluate((from): ShownCheck | null => {
		const line = document.querySelector<HTMLElement>(".postkit-drop-line");
		if (!line) return null;
		const { dropHost = "", dropIndex = "0", dropMode = "" } = line.dataset;
		const { doc, schema } = window.__postkit!.view.state;
		const node = doc.nodeAt(from)!;
		const at = dropHost === "doc" ? null : Number(dropHost);
		const host = at === null ? doc : doc.nodeAt(at)!;
		const index = Number(dropIndex);
		const { list, listItem, paragraph } = schema.nodes;
		const listy = [list, listItem, paragraph].includes(node.type);
		const accepts = (parent: typeof doc, where: number, type = node.type) =>
			parent.canReplaceWith(where, where, type);
		const splitOk = () => {
			if (at === null || host.type !== list) return false;
			const $host = doc.resolve(at);
			const inside = index > 0 && index < host.childCount;
			return inside && accepts($host.parent, $host.index());
		};
		const checks: Record<string, () => boolean> = {
			insert: () => accepts(host, index),
			split: splitOk,
			nest: () => host.type === listItem && listy && accepts(host, 1, list),
			wrap: () => accepts(host, index, list),
			items: () => host.type === list && listy,
		};
		return {
			mode: dropMode,
			host: dropHost,
			hostType: host.type.name,
			index,
			ok: checks[dropMode]?.() ?? false,
		};
	}, source);

const gapPoints = (page: Page) =>
	page.evaluate(() => {
		const selector =
			".postkit-content :is(p, h1, h2, h3, h4, h5, h6, li, pre, blockquote, table, .postkit-component)";
		const points: { x: number; y: number }[] = [];
		for (const element of Array.from(document.querySelectorAll(selector))) {
			const box = element.getBoundingClientRect();
			if (box.height === 0 || box.top < 8 || box.bottom > innerHeight - 8)
				continue;
			for (const y of [box.top - 3, box.bottom + 3])
				for (const x of [box.left + 12, box.left + 60]) points.push({ x, y });
		}
		return points;
	});

export const probeShownLines = async (page: Page, target: Locator) => {
	const source = await posOf(target);
	await liftGrip(page, await grabHandle(page, target));
	const seen: ShownCheck[] = [];
	const height = await page.evaluate(() => document.body.scrollHeight);
	const view = page.viewportSize()!.height;
	for (let top = 0; top < height; top += view - 200) {
		await page.evaluate((y) => window.scrollTo(0, y), top);
		await settleFrames(page);
		for (const point of await gapPoints(page)) {
			await page.mouse.move(point.x, point.y);
			await settleFrames(page);
			const shown = await shownCheck(page, source);
			if (shown) seen.push(shown);
		}
	}
	await page.keyboard.press("Escape");
	await page.mouse.up();
	await settleFrames(page);
	return seen;
};
