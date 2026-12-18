import { expect, type Locator, type Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { grabHandle, liftGrip, posOf, type LineTarget } from "./drag";
import { glide } from "./drag-glide";
import type { DragStats } from "blog.hloth.dev-editor/src/plugins/drag-stats.ts";
import { settleSaves } from "./settle";

type Probe = {
	tasks: { start: number; duration: number }[];
	from: number;
	droppedAt: number;
	endedAt: number;
	hiddenAt: number;
	lineMutations: number;
	lineFrames: number;
	shown: ProbeLine | null;
	stop: () => void;
};

type ProbeLine = LineTarget & { hostType: string };

declare global {
	interface Window {
		__dragProbe?: Probe;
	}
}

const AFTER_DROP_MS = 3000;

const installProbe = (page: Page) =>
	page.evaluate(() => {
		const LINE = ".postkit-drop-line";
		const readLine = (): ProbeLine | null => {
			const line = document.querySelector<HTMLElement>(LINE);
			if (!line) return null;
			const { doc } = window.__postkit!.view.state;
			const { dropKind: kind = "", dropHost, dropIndex } = line.dataset;
			const host = dropHost === "doc" ? null : Number(dropHost);
			const parent = host === null ? doc : doc.nodeAt(host);
			if (!parent) return null;
			const index = Number(dropIndex);
			const previous =
				kind === "child" ? parent.firstChild : parent.maybeChild(index - 1);
			return {
				host,
				index,
				kind,
				before: previous?.textContent.replace(/\s+/g, " ").trim() ?? "",
				adjacent: false,
				hostType: kind === "child" ? "listItem" : parent.type.name,
			};
		};
		const probe: Probe = {
			tasks: [],
			from: performance.now(),
			droppedAt: Infinity,
			endedAt: Infinity,
			hiddenAt: Infinity,
			lineMutations: 0,
			lineFrames: 0,
			shown: null,
			stop: () => undefined,
		};
		window.__dragProbe = probe;
		const tasks = new PerformanceObserver((list) => {
			for (const entry of list.getEntries())
				probe.tasks.push({ start: entry.startTime, duration: entry.duration });
		});
		tasks.observe({ type: "longtask" });
		const touches = (node: Node) =>
			node instanceof Element &&
			(node.matches(LINE) || node.querySelector(LINE) !== null);
		const lines = new MutationObserver((records) => {
			for (const record of records) {
				const removed = Array.from(record.removedNodes).some(touches);
				if (removed && probe.hiddenAt === Infinity)
					probe.hiddenAt = performance.now();
				if (probe.hiddenAt === Infinity) continue;
				const added = Array.from(record.addedNodes).some(touches);
				const changed = record.type === "attributes" && touches(record.target);
				if (added || changed) probe.lineMutations += 1;
			}
		});
		lines.observe(document.body, {
			subtree: true,
			childList: true,
			attributes: true,
		});
		let frame = 0;
		const watch = () => {
			if (probe.droppedAt !== Infinity && document.querySelector(LINE))
				probe.lineFrames += 1;
			frame = requestAnimationFrame(watch);
		};
		frame = requestAnimationFrame(watch);
		const onDrop = () => {
			probe.droppedAt = performance.now();
			probe.shown = readLine();
		};
		const onEnd = () => void (probe.endedAt = performance.now());
		window.addEventListener("drop", onDrop, true);
		window.addEventListener("dragend", onEnd, true);
		probe.stop = () => {
			tasks.disconnect();
			lines.disconnect();
			cancelAnimationFrame(frame);
			window.removeEventListener("drop", onDrop, true);
			window.removeEventListener("dragend", onEnd, true);
		};
	});

export type DragRun = {
	stats: DragStats | null;
	shown: ProbeLine | null;
	longTasks: number[];
	lineMutations: number;
	lineFrames: number;
	dropped: boolean;
	source: number;
};

type DragOptions = {
	steps?: number;
	settle?: boolean;
	paced?: boolean;
	via?: () => Promise<{ x: number; y: number }>;
	midway?: () => Promise<void>;
};

export const measuredDrag = async (
	page: Page,
	target: Locator,
	to: () => Promise<{ x: number; y: number }>,
	{ steps = 60, settle = true, paced = false, via, midway }: DragOptions = {},
): Promise<DragRun> => {
	const source = await posOf(target);
	const grip = await grabHandle(page, target);
	await installProbe(page);
	let at = await liftGrip(page, grip);
	if (midway) {
		const first = await to();
		const half = { x: first.x, y: (first.y + grip.y) / 2 };
		await glide(page, at, half, steps / 2, paced);
		at = half;
		const before = await page.evaluate(() => window.scrollY);
		await midway();
		expect(await page.evaluate(() => window.scrollY)).not.toBe(before);
	}
	if (via) {
		const stop = await via();
		await glide(page, at, stop, steps / 2, paced);
		at = stop;
	}
	const point = await to();
	await glide(page, at, point, midway || via ? steps / 2 : steps, paced);
	if (settle) await settleFrames(page);
	await page.mouse.up();
	await settleSaves(page);
	const result = await page.evaluate((after) => {
		const probe = window.__dragProbe!;
		probe.stop();
		const end = Math.max(probe.droppedAt, probe.endedAt);
		return {
			stats: window.__postkit!.dragStats(),
			shown: probe.shown,
			longTasks: probe.tasks
				.filter(({ start }) => start >= probe.from && start <= end + after)
				.map(({ duration }) => duration),
			lineMutations: probe.lineMutations,
			lineFrames: probe.lineFrames,
			dropped: probe.droppedAt !== Infinity,
		};
	}, AFTER_DROP_MS);
	return { ...result, source };
};
