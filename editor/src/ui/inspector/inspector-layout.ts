export const GAP = 8;
export const EDGE = 12;
export const SIDE_MIN = 280;
export const SIDE_MAX = 320;
export const SLACK = GAP + EDGE;
export const KEEP_VISIBLE = 120;
export const PEEK_HEIGHT = 40;
export const SHEET_SHARE = 0.5;

export type Box = { top: number; bottom: number; left: number; right: number };

export type PlacementInput = {
	viewport: { width: number; height: number };
	column: { left: number; right: number };
	block: Box;
	panelHeight?: number;
	fullBleed?: boolean;
};

export type SidePlacement = {
	form: "side";
	width: number;
	left: number;
	top: number;
	maxHeight: number;
	coverage: "none" | "column-part";
};

export type SheetPlacement = {
	form: "sheet";
	maxHeight: number;
	coverage: "none" | "top-120";
};

export type Placement = SidePlacement | SheetPlacement;

export const sideWidth = (viewportWidth: number, columnRight: number) => {
	const room = viewportWidth - columnRight - SLACK;
	return room >= SIDE_MIN ? Math.min(SIDE_MAX, Math.floor(room)) : null;
};

export const sheetMaxHeight = (viewportHeight: number) =>
	Math.floor(viewportHeight * SHEET_SHARE);

const clamp = (value: number, low: number, high: number) =>
	Math.min(Math.max(value, low), Math.max(low, high));

export const inspectorPlacement = ({
	viewport,
	column,
	block,
	panelHeight,
	fullBleed = false,
}: PlacementInput): Placement => {
	const width = sideWidth(viewport.width, column.right);
	if (width !== null) {
		const maxHeight = viewport.height - 2 * EDGE;
		const height = Math.min(panelHeight ?? 0, maxHeight);
		return {
			form: "side",
			width,
			left: Math.round(column.right + GAP),
			top: Math.round(clamp(block.top, EDGE, viewport.height - EDGE - height)),
			maxHeight,
			coverage: fullBleed ? "column-part" : "none",
		};
	}
	const maxHeight = sheetMaxHeight(viewport.height);
	const sheet = Math.min(panelHeight ?? maxHeight, maxHeight);
	const free = viewport.height - sheet;
	return {
		form: "sheet",
		maxHeight,
		coverage: block.bottom - block.top <= free - 2 * EDGE ? "none" : "top-120",
	};
};

export type RevealInput = {
	viewportHeight: number;
	block: Box;
	inset: number;
	top?: number;
};

export const revealDelta = ({
	viewportHeight,
	block,
	inset,
	top = EDGE,
}: RevealInput) => {
	const bottomLimit = viewportHeight - inset - EDGE;
	if (block.bottom - block.top > bottomLimit - top) return block.top - top;
	if (block.top < top) return block.top - top;
	if (block.bottom > bottomLimit) return block.bottom - bottomLimit;
	return 0;
};

export const uncoveredTop = (block: Box, coveredFrom: number) =>
	Math.min(block.bottom, coveredFrom) - block.top;
