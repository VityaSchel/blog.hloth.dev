import { expect, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "./editor";
import { hoverTable, TABLE_TEXT } from "./table-edit";
import { readRealPost } from "./real-post";
import { countSaves } from "./save-count";
import type { Box } from "./table-narrow-probe";
import { settleSaves } from "./settle";

export type BarName = "Add row" | "Add column";

type Preview = {
	cells: number;
	removing: boolean;
	inView: boolean;
	overflow: number;
	barDrift: number;
	ghosts: Box | null;
	bar: Box;
	next: Box | null;
};

const preview = (page: Page, name: BarName, pointer: number) =>
	page.evaluate(
		({ name, pointer, text }): Preview => {
			const ghosts = Array.from(
				document.querySelectorAll("[data-postkit-table-preview]"),
			);
			const plain = ({ left, top, right, bottom }: DOMRect) => ({
				left,
				top,
				right,
				bottom,
			});
			const union = ghosts
				.map((ghost) => plain(ghost.getBoundingClientRect()))
				.reduce<Box | null>(
					(all, box) =>
						all && {
							left: Math.min(all.left, box.left),
							top: Math.min(all.top, box.top),
							right: Math.max(all.right, box.right),
							bottom: Math.max(all.bottom, box.bottom),
						},
					ghosts.length
						? { ...plain(ghosts[0].getBoundingClientRect()) }
						: null,
				);
			const table = Array.from(
				document.querySelectorAll(".postkit-content table"),
			).find((element) => element.textContent?.includes(text));
			const sibling = table?.nextElementSibling;
			const width = document.documentElement.clientWidth;
			const bar = document
				.querySelector(`[aria-label="${name}"]`)!
				.getBoundingClientRect();
			const center =
				name === "Add row"
					? (bar.top + bar.bottom) / 2
					: (bar.left + bar.right) / 2;
			return {
				cells: ghosts.length,
				removing: ghosts.some((ghost) => ghost.hasAttribute("data-remove")),
				inView:
					bar.right <= width &&
					ghosts.every((ghost) => {
						const box = ghost.getBoundingClientRect();
						return box.left >= 0 && box.right <= width;
					}),
				overflow: document.documentElement.scrollWidth - width,
				barDrift: Math.round(Math.abs(center - pointer)),
				ghosts: union,
				bar: plain(bar),
				next: sibling ? plain(sibling.getBoundingClientRect()) : null,
			};
		},
		{ name, pointer, text: TABLE_TEXT },
	);

const docHash = (page: Page) =>
	page.evaluate(() => window.__postkit!.snapshot().hash);

export type BarDrag = {
	previews: Preview[];
	hashesDuring: string[];
	filesDuring: string[];
	fileBefore: string;
	before: string;
	after: string;
	during: { posts: number; writes: number };
	release: { posts: number; writes: number };
};

export const dragBar = async (
	page: Page,
	name: BarName,
	offsets: number[],
): Promise<BarDrag> => {
	await hoverTable(page);
	const bar = page.getByRole("button", { name });
	const box = (await bar.boundingBox())!;
	const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	const at = (offset: number) =>
		name === "Add row"
			? { x: start.x, y: start.y + offset }
			: { x: start.x + offset, y: start.y };
	await page.mouse.move(start.x, start.y, { steps: 2 });
	await settleFrames(page);
	await waitForSaved(page);
	const before = await docHash(page);
	const fileBefore = await readRealPost();
	const saves = await countSaves(page);
	const filesDuring: string[] = [];
	await page.mouse.down();
	const previews: Preview[] = [];
	const hashesDuring: string[] = [];
	const view = page.viewportSize()!;
	for (const offset of offsets) {
		const point = at(offset);
		expect(
			{
				x: point.x >= 0 && point.x <= view.width,
				y: point.y >= 0 && point.y <= view.height,
			},
			`${name} drag to ${offset} leaves the viewport`,
		).toEqual({ x: true, y: true });
		await page.mouse.move(point.x, point.y, { steps: 6 });
		await settleFrames(page);
		previews.push(
			await preview(page, name, name === "Add row" ? point.y : point.x),
		);
		hashesDuring.push(await docHash(page));
		filesDuring.push(await readRealPost());
	}
	const during = { posts: saves.posts(), writes: saves.writes() };
	await page.mouse.up();
	await settleFrames(page);
	await settleSaves(page);
	const release = {
		posts: saves.posts() - during.posts,
		writes: saves.writes() - during.writes,
	};
	saves.stop();
	const after = await docHash(page);
	return {
		previews,
		hashesDuring,
		filesDuring,
		fileBefore,
		before,
		after,
		during,
		release,
	};
};
