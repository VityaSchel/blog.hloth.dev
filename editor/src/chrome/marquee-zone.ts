import { HIT_SIZE, type GutterLayout, type Span } from "./gutter-layout";

export type MarqueePoint = { x: number; y: number };

export type MarqueeContext = {
	gripLineY?: number | null;
	betweenBlocks?: boolean;
};

const inside = (x: number, { from, to }: Span) => x >= from && x < to;

const onHandle = (
	{ x, y }: MarqueePoint,
	layout: GutterLayout,
	gripLineY: number | null,
) =>
	gripLineY !== null &&
	Math.abs(y - gripLineY) <= HIT_SIZE / 2 &&
	layout.hitBoxes.some((box) => inside(x, box));

export const marqueeStart = (
	point: MarqueePoint,
	layout: GutterLayout,
	{ gripLineY = null, betweenBlocks = false }: MarqueeContext = {},
) => {
	if (onHandle(point, layout, gripLineY)) return false;
	const { gutter, margin } = layout.marquee;
	if (inside(point.x, gutter) || inside(point.x, margin)) return true;
	return betweenBlocks && layout.option !== "B";
};
