export const VISIBLE_PX = 40;

export type Box = Pick<DOMRect, "top" | "bottom" | "width" | "height">;

export const isOffScreen = (box: Box, viewportHeight: number) => {
	if (box.width <= 0 || box.height <= 0) return true;
	const shown = Math.min(box.bottom, viewportHeight) - Math.max(box.top, 0);
	return shown < Math.min(VISIBLE_PX, box.height);
};

export const elementOffScreen = (element: Element) =>
	!element.isConnected ||
	isOffScreen(
		element.getBoundingClientRect(),
		element.ownerDocument.defaultView?.innerHeight ?? 0,
	);

export const placeOffScreen = (place: Element | null) =>
	!place || elementOffScreen(place);
