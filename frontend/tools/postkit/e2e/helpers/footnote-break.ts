import type { Shape } from "./parity-collect";

export const FOOTNOTE_BREAK = "firefox-footnote-break";

const ROB_PIKE = /Don.t\s*communicate\s*by\s*shar/;

export const isRobPikeLabel = (label: string) =>
	label.startsWith("blockquote ") && ROB_PIKE.test(label);

export const robPikeIndex = (shapes: (Shape | string)[]) =>
	shapes.findIndex(
		(shape) =>
			typeof shape !== "string" &&
			shape.tag === "blockquote" &&
			ROB_PIKE.test(JSON.stringify(shape)),
	);

export const withoutRobPike = (diff: string[], index: number) =>
	index < 0 ? diff : diff.filter((line) => !line.startsWith(`#${index} > `));

const QUOTE_MARK_SLACK = 24;

export const withoutQuoteMark = (diff: string[], index: number) => {
	const mark = new RegExp(
		`^#${index} > blockquote\\[0\\] > p\\[\\d+\\] > sup width: (\\d+) ≠ (\\d+)$`,
	);
	return diff.filter((line) => {
		const match = mark.exec(line);
		if (!match) return true;
		const extra = Number(match[1]) - Number(match[2]);
		return extra <= 0 || extra > QUOTE_MARK_SLACK;
	});
};
