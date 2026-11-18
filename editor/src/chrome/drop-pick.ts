import type { DropGap } from "./drop-gaps";

const TIE = 4;
const EDGE = 12;

const distance = ({ line }: DropGap, x: number, y: number) =>
	line.axis === "y"
		? Math.abs(y - line.at)
		: Math.abs(x - line.at) + Math.max(0, line.top - y, y - line.bottom);

const captures = ({ box }: DropGap, x: number, y: number) =>
	Boolean(
		box &&
			x >= box.left &&
			x <= box.right &&
			y >= box.top + EDGE &&
			y <= box.bottom - EDGE,
	);

export const pickGap = (gaps: DropGap[], x: number, y: number) => {
	const row = gaps.filter((gap) => captures(gap, x, y));
	let best: DropGap | null = null;
	for (const gap of row.length ? row : gaps)
		if (!best || distance(gap, x, y) < distance(best, x, y)) best = gap;
	if (!best || best.line.axis === "x") return best;
	const anchor = best.line.at;
	const near = gaps.filter(
		(gap) => gap.line.axis === "y" && Math.abs(gap.line.at - anchor) <= TIE,
	);
	const reached = near.filter((gap) => gap.activate <= x);
	const pool = reached.length ? reached : near;
	const pick = reached.length ? Math.max : Math.min;
	const target = pick(...pool.map((gap) => gap.activate));
	return pool.find((gap) => gap.activate === target) ?? best;
};
