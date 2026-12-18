import type { Page } from "@playwright/test";
import { settleFrames } from "./editor";
import { CONTAINERS } from "./handle-probe";
import type { Point } from "./components";

type GapMiss = {
	container: string;
	y: number;
	x: number;
	count: number;
	handle: string;
	nearest: string[];
};

type SweepReport = {
	samples: number;
	gaps: number;
	containers: string[];
	misses: GapMiss[];
};

type Sample = Point & { gap: boolean; inside: boolean };

type Verdict = {
	scope: string;
	count: number;
	handle: string;
	nearest: string[];
	container: string | null;
};

declare global {
	interface Window {
		__handleSweep?: {
			spans: number[];
			plan: (index: number) => Sample[];
			check: (index: number, x: number, y: number) => Verdict;
		};
		__handleSweepPointer?: [number, number];
	}
}

const install = ([containers, only]: readonly [string[], string[]]) => {
	const EDGE = 12;
	const WRAPPERS = ["list", "blockquote"];
	const view = window.__postkit!.view;
	const doc = view.state.doc;
	const spans: number[] = [];
	const owners: number[] = [];
	doc.descendants((node, pos, parent, index) => {
		const name = node.type.name;
		if (containers.includes(name)) {
			if (!only.length || only.includes(name)) spans.push(pos);
		} else if (!(parent?.type.name === "listItem" && index === 0))
			owners.push(pos);
		return !node.isTextblock && name !== "table";
	});
	const box = (pos: number) => {
		const dom = view.nodeDOM(pos) as HTMLElement;
		const note = dom.matches("li[data-footnote] > [data-postkit-tight]");
		return (note ? dom.parentElement! : dom).getBoundingClientRect();
	};
	const label = (pos: number) =>
		`${doc.nodeAt(pos)?.type.name ?? "none"}@${pos}`;
	const inside = (pos: number) => {
		const node = doc.nodeAt(pos)!;
		return owners.filter((at) => at > pos && at < pos + node.nodeSize);
	};
	const plan = (index: number): Sample[] => {
		const pos = spans[index];
		(view.nodeDOM(pos) as HTMLElement).scrollIntoView({ block: "center" });
		const outer = box(pos);
		const children = inside(pos).map(box);
		const samples: Sample[] = [];
		for (let y = Math.floor(outer.top) - 4; y <= outer.bottom + 4; y += 2) {
			const gap =
				y > outer.top &&
				y < outer.bottom &&
				!children.some((child) => y >= child.top && y <= child.bottom);
			const within = y >= outer.top && y <= outer.bottom;
			if (gap)
				for (const x of [outer.left + 4, outer.left + 40])
					samples.push({ x, y, gap, inside: within });
			else if ((y - Math.floor(outer.top)) % 8 === 0)
				for (const x of [outer.left - 20, outer.left + 4, outer.left + 40])
					samples.push({ x, y, gap, inside: within });
		}
		return samples;
	};
	const edgeWrapper = (x: number, y: number) => {
		let found: number | null = null;
		doc.descendants((node, at) => {
			if (found !== null || node.isTextblock) return false;
			if (!WRAPPERS.includes(node.type.name)) return true;
			const rect = box(at);
			if (y < rect.top || y > rect.bottom) return false;
			if (x >= rect.left && x <= rect.left + EDGE) found = at;
			return found === null;
		});
		return found;
	};
	const check = (index: number, sampleX: number, sampleY: number): Verdict => {
		const [x, y] = window.__handleSweepPointer ?? [sampleX, sampleY];
		const pos = spans[index];
		const edge = edgeWrapper(x, y);
		const found = Array.from(
			document.querySelectorAll<HTMLElement>("[data-postkit-handle]"),
		).map((handle) => Number(handle.dataset.postkitHandle));
		const distances = inside(pos).map((at) => {
			const child = box(at);
			const distance =
				y < child.top ? child.top - y : Math.max(0, y - child.bottom);
			return { at, distance };
		});
		const closest = Math.min(...distances.map((entry) => entry.distance));
		const hit = found.find(
			(at) =>
				at !== edge && containers.includes(doc.nodeAt(at)?.type.name ?? ""),
		);
		return {
			scope: label(pos),
			count: found.length,
			handle: found.length ? label(found[0]) : "none",
			nearest: [
				...distances
					.filter((entry) => entry.distance <= closest + 0.5)
					.flatMap(({ at }) => [
						at,
						...inside(at).filter((x) => x === found[0]),
					])
					.map(label),
				...(edge === null ? [] : [label(edge)]),
			],
			container: hit === undefined ? null : label(hit),
		};
	};
	window.__handleSweep = { spans, plan, check };
	window.addEventListener("pointermove", (event) => {
		window.__handleSweepPointer = [event.clientX, event.clientY];
	});
	return spans.length;
};

export const sweepContainers = async (
	page: Page,
	only: string[] = [],
): Promise<SweepReport> => {
	const size = await page.evaluate(install, [CONTAINERS, only] as const);
	const empty = { samples: 0, gaps: 0, containers: [], misses: [] };
	const report: SweepReport = empty;
	for (let index = 0; index < size; index += 1) {
		const samples = await page.evaluate(
			(at) => window.__handleSweep!.plan(at),
			index,
		);
		await settleFrames(page);
		const away = (page.viewportSize()?.width ?? 1280) - 2;
		for (const sample of samples) {
			await page.mouse.move(away, sample.y);
			await page.mouse.move(sample.x, sample.y);
			await settleFrames(page);
			const verdict = await page.evaluate(
				([at, x, y]) => window.__handleSweep!.check(at, x, y),
				[index, sample.x, sample.y] as const,
			);
			report.samples += 1;
			if (verdict.container) report.containers.push(verdict.container);
			if (!sample.gap) continue;
			report.gaps += 1;
			if (verdict.count !== 1 || !verdict.nearest.includes(verdict.handle))
				report.misses.push({
					container: verdict.scope,
					y: sample.y,
					x: sample.x,
					count: verdict.count,
					handle: verdict.handle,
					nearest: verdict.nearest,
				});
		}
	}
	report.containers = [...new Set(report.containers)];
	return report;
};
