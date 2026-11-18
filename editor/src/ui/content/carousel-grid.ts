import type { Platform } from "blog.hloth.dev-shared/src/shortcut-format";
import type { KeyInput } from "../../commands/match";
import { matchesEntry } from "../../commands/run";
import { platform as detected } from "../../commands/platform";

export type Cell = 0 | 1;

export type GridAction =
	| { kind: "focus"; row: number; cell: Cell }
	| { kind: "move"; delta: number }
	| { kind: "remove" }
	| { kind: "menu" }
	| null;

const clamp = (value: number, count: number) =>
	Math.max(0, Math.min(value, count - 1));

const COMMANDS: [string, Exclude<GridAction, null | { kind: "focus" }>][] = [
	["carousel.rowUp", { kind: "move", delta: -1 }],
	["carousel.rowDown", { kind: "move", delta: 1 }],
	["carousel.rowMenu", { kind: "menu" }],
	["carousel.rowRemove", { kind: "remove" }],
];

export const gridAction = (
	event: KeyInput,
	row: number,
	cell: Cell,
	count: number,
	platform: Platform = detected,
): GridAction => {
	for (const [id, action] of COMMANDS)
		if (matchesEntry(event, id, platform)) return action;
	if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)
		return null;
	const focus = (next: number, nextCell = cell): GridAction => ({
		kind: "focus",
		row: clamp(next, count),
		cell: nextCell,
	});
	if (event.key === "ArrowUp") return focus(row - 1);
	if (event.key === "ArrowDown") return focus(row + 1);
	if (event.key === "Home") return focus(0);
	if (event.key === "End") return focus(count - 1);
	if (event.key === "ArrowLeft") return focus(row, 0);
	if (event.key === "ArrowRight") return focus(row, 1);
	return null;
};

export const dropIndex = (tops: number[], bottom: number, y: number) => {
	for (const [index, top] of tops.entries()) {
		const next = tops[index + 1] ?? bottom;
		if (y < (top + next) / 2) return index;
	}
	return tops.length;
};

export const reorderTarget = (from: number, gap: number) =>
	gap > from ? gap - 1 : gap;

const rowTops = (grid: HTMLElement) => {
	const rows = Array.from(
		grid.querySelectorAll<HTMLElement>("[data-carousel-row]"),
	);
	const last = rows.at(-1);
	return {
		tops: rows.map((row) => row.offsetTop),
		bottom: last ? last.offsetTop + last.offsetHeight : 0,
	};
};

export const gapAt = (grid: HTMLElement, clientY: number) => {
	const { tops, bottom } = rowTops(grid);
	return dropIndex(tops, bottom, clientY - grid.getBoundingClientRect().top);
};

export const gapTop = (grid: HTMLElement, gap: number) => {
	const { tops, bottom } = rowTops(grid);
	return (tops[gap] ?? bottom) - 1;
};

export const carriesFiles = (event: DragEvent) =>
	Boolean(event.dataTransfer?.types.includes("Files"));

export const cellOfTarget = (
	target: EventTarget | null,
): [number, Cell] | null => {
	if (!(target instanceof Element)) return null;
	const row = target
		.closest("[data-carousel-row]")
		?.getAttribute("data-carousel-row");
	if (row === null || row === undefined) return null;
	return [Number(row), target.closest("[data-carousel-menu]") ? 1 : 0];
};
