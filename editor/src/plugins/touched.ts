import type { Transaction } from "prosemirror-state";

export const touched = (tr: Transaction) => {
	const ranges: [number, number][] = [];
	tr.steps.forEach((step, index) => {
		const span = (from: number, to: number, after: number) => {
			const rest = tr.mapping.slice(after);
			ranges.push([rest.map(from, -1), rest.map(to, 1)]);
		};
		const { from, to } = step as unknown as { from?: number; to?: number };
		if (typeof from === "number" && typeof to === "number")
			span(from, to, index);
		step
			.getMap()
			.forEach((_start, _end, start, end) => span(start, end, index + 1));
	});
	return ranges;
};
