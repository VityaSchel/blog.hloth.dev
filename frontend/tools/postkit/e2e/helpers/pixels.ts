import sharp from "sharp";

export const comparePng = async (a: Buffer, b: Buffer, tolerance = 24) => {
	const [left, right] = await Promise.all(
		[a, b].map((buffer) =>
			sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
		),
	);
	const width = Math.min(left.info.width, right.info.width);
	const height = Math.min(left.info.height, right.info.height);
	let differing = Math.abs(
		left.info.width * left.info.height - right.info.width * right.info.height,
	);
	const bounds = { top: height, left: width, bottom: 0, right: 0 };
	for (let y = 0; y < height; y += 1)
		for (let x = 0; x < width; x += 1) {
			const i = (y * left.info.width + x) * 4;
			const j = (y * right.info.width + x) * 4;
			const delta =
				Math.abs(left.data[i] - right.data[j]) +
				Math.abs(left.data[i + 1] - right.data[j + 1]) +
				Math.abs(left.data[i + 2] - right.data[j + 2]);
			if (delta > tolerance) {
				differing += 1;
				bounds.top = Math.min(bounds.top, y);
				bounds.left = Math.min(bounds.left, x);
				bounds.bottom = Math.max(bounds.bottom, y);
				bounds.right = Math.max(bounds.right, x);
			}
		}
	return {
		differing,
		bounds,
		sizes: [left.info, right.info].map(
			(info) => `${info.width}x${info.height}`,
		),
		total: Math.max(
			left.info.width * left.info.height,
			right.info.width * right.info.height,
		),
	};
};
