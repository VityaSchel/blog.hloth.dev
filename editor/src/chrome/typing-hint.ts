export const HINT_MS = 4000;
export const HINT_HEIGHT = 28;
export const HINT_GAP = 6;
const EDGE = 8;

type Box = Pick<DOMRect, "left" | "top" | "bottom">;

export const hintPlacement = (
	block: Box,
	side: "above" | "below",
	viewportHeight: number,
	edge = EDGE,
) => {
	const above = block.top - HINT_GAP - HINT_HEIGHT;
	const below = block.bottom + HINT_GAP;
	const fitsAbove = above >= edge;
	const fitsBelow = below + HINT_HEIGHT <= viewportHeight - edge;
	const top =
		side === "below"
			? fitsBelow || !fitsAbove
				? below
				: above
			: fitsAbove || !fitsBelow
				? above
				: below;
	return { left: Math.max(edge, block.left), top };
};
