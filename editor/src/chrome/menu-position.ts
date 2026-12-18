export const MENU_OFFSET = 4;
export const MENU_PADDING = 12;
export const MENU_CAP = 360;

export const snappedOffset = (bottom: number) =>
	MENU_OFFSET + Math.ceil(bottom) - bottom;

export type Box = { left: number; top: number; right: number; bottom: number };
export type Size = { width: number; height: number };

export type MenuPlacement = {
	side: "bottom" | "top";
	x: number;
	y: number;
	maxHeight: number;
	scroll: number;
};

const clamp = (value: number, low: number, high: number) =>
	Math.max(low, Math.min(value, high));

export const placeMenu = (
	anchor: Box,
	menu: Size,
	viewport: Size,
): MenuPlacement => {
	const below = viewport.height - anchor.bottom - MENU_OFFSET;
	const above = anchor.top - MENU_OFFSET;
	const fitsBelow = menu.height <= below - MENU_PADDING;
	const side = fitsBelow || below >= above ? "bottom" : "top";
	const room = side === "bottom" ? below : above;
	const maxHeight = Math.max(0, Math.min(MENU_CAP, room - 2 * MENU_PADDING));
	const height = Math.min(menu.height, maxHeight);
	const x = clamp(
		anchor.left,
		MENU_PADDING,
		Math.max(MENU_PADDING, viewport.width - MENU_PADDING - menu.width),
	);
	const y =
		side === "bottom"
			? anchor.bottom + MENU_OFFSET
			: anchor.top - MENU_OFFSET - height;
	return { side, x, y, maxHeight, scroll: 0 };
};

export const pointAnchor = (x: number, y: number): Box => ({
	left: x,
	top: y,
	right: x,
	bottom: y,
});
