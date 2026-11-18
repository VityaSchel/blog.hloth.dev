import type { Page } from "@playwright/test";
import { settleFrames, waitForRenders } from "./editor";
import { installProbe, type HandleProbe } from "./handle-probe";

const prepare = (page: Page, index: number) =>
	page.evaluate((at) => window.__handleProbe!.prepare(at), index);

const probeOne = async (page: Page, index: number) => {
	await prepare(page, index);
	await settleFrames(page);
	await waitForRenders(page);
	const point = await prepare(page, index);
	await settleFrames(page);
	await page.mouse.move(point.x, point.y, { steps: 2 });
	await settleFrames(page);
	return page.evaluate((at) => window.__handleProbe!.read(at), index);
};

export const probeHandles = async (
	page: Page,
	group?: string,
): Promise<HandleProbe[]> => {
	const size = await installProbe(page);
	const census = await page.evaluate(() => window.__handleProbe!.census);
	const probes: HandleProbe[] = [];
	for (let index = 0; index < size; index += 1) {
		if (group && census[index].group !== group) continue;
		await page.mouse.move(0, 0);
		let probe = await probeOne(page, index);
		if (probe.count === 0) probe = await probeOne(page, index);
		probes.push(probe);
	}
	return probes;
};

export const handleTarget = (page: Page) =>
	page.evaluate(() => {
		const handle = document.querySelector<HTMLElement>("[data-postkit-handle]");
		if (!handle) return null;
		const pos = Number(handle.dataset.postkitHandle);
		const box = handle.getBoundingClientRect();
		const node = window.__postkit!.view.state.doc.nodeAt(pos);
		return {
			pos,
			type: node?.type.name ?? "none",
			center: box.top + box.height / 2,
		};
	});

export const listWith = (page: Page, item: string) =>
	page.locator(".postkit-content :is(ul, ol)").filter({
		has: page.locator(":scope > li", { hasText: new RegExp(`^${item}$`) }),
	});

export const replaceLast = (text: string, from: string, to: string) => {
	const at = text.lastIndexOf(from);
	return at < 0 ? text : text.slice(0, at) + to + text.slice(at + from.length);
};
