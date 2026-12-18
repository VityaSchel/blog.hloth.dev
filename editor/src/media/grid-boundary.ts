type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

export type GridSpot = {
	boundary: number;
	x: number;
	top: number;
	height: number;
};

const gap = (from: number, to: number, at: number) =>
	Math.max(from - at, 0, at - to);

const distance = ({ left, right, top, bottom }: Box, x: number, y: number) =>
	Math.hypot(gap(left, right, x), gap(top, bottom, y));

export const gridSpot = (
	boxes: Box[],
	x: number,
	y: number,
): GridSpot | null => {
	let nearest = -1;
	let least = Infinity;
	boxes.forEach((box, index) => {
		const away = distance(box, x, y);
		if (away < least) [nearest, least] = [index, away];
	});
	const box = boxes[nearest];
	if (!box) return null;
	const after = x >= (box.left + box.right) / 2;
	return {
		boundary: nearest + (after ? 1 : 0),
		x: after ? box.right : box.left,
		top: box.top,
		height: box.bottom - box.top,
	};
};
