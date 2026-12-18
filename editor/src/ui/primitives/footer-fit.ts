export type FooterHint = "navigate" | "choose" | "close";

export type FooterFit = {
	available: number;
	gap: number;
	minLeft?: number;
	widths: Record<FooterHint, number>;
};

export const FOOTER_HINTS: readonly FooterHint[] = [
	"navigate",
	"choose",
	"close",
];
const DROP_ORDER: readonly FooterHint[] = ["close", "navigate"];
const SUBPIXEL = 0.5;

const needed = (
	hints: readonly FooterHint[],
	{ gap, minLeft, widths }: FooterFit,
) => {
	const slots = hints.length + (minLeft === undefined ? 0 : 1);
	const content = hints.reduce((sum, hint) => sum + widths[hint], 0);
	return content + (minLeft ?? 0) + gap * Math.max(slots - 1, 0);
};

export const droppedHints = (fit: FooterFit): FooterHint[] => {
	if (fit.available <= 0) return [];
	const dropped: FooterHint[] = [];
	for (const hint of DROP_ORDER) {
		const kept = FOOTER_HINTS.filter((each) => !dropped.includes(each));
		if (needed(kept, fit) <= fit.available + SUBPIXEL) break;
		dropped.push(hint);
	}
	return dropped;
};
