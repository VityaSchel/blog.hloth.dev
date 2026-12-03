export type Direction = "row" | "column";

export const GALLERY_LAYOUTS = ["rows", "featured", "columns"] as const;

export type GalleryLayoutName = (typeof GALLERY_LAYOUTS)[number];

export type GalleryNode =
	| { index: number; size: number }
	| {
			direction: Direction;
			size: number;
			children: GalleryNode[];
			fill?: number;
	  };

export interface GalleryLayout {
	ratio: number;
	band: number;
	root: GalleryNode;
}

interface Album {
	width: number;
	height: number;
	root: GalleryNode;
	band?: number;
}

export const GALLERY_COLUMN = 680;
export const GALLERY_ROW_MAX = 400;
export const MAX_PER_ROW = 4;
export const MAX_PER_ALBUM = 10;
const ROW_TARGET = 290;
const MIN_CELL = 130;
const NARROWEST = 2 / 3;
const WIDEST = 2.75;
const TOP_HEAVY = 0.02;
const CRAMPED = 10;
const FIT_HEIGHT = 720;
const HEIGHT_WEIGHTS = [0, 0.25, 0.5, 1, 2, 4];
const SIDE_LINES = [2, 3];
const SIDE_PER_ROW = 3;
const SIDE_MAX = 9;
const STRETCH_LIMIT = 0.1;
const NARROWING = 3;
const FEATURED_PER_ROW = 3;
const MIN_SHARE = 0.15;
const COMPACT_HEIGHT = 1;
const COMPLEX_HEIGHT = 4 / 3;
const MAX_SIMPLE_RATIO = 2;
const HEAD_HEIGHT_SHARE = 0.66;

const shapeOf = (ratio: number) =>
	ratio > 1.2 ? "wide" : ratio < 0.8 ? "narrow" : "square";

const clamp = (value: number, min: number, max: number) =>
	Math.min(Math.max(value, min), max);

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

const leaf = (index: number, size: number): GalleryNode => ({ index, size });

const split = (
	direction: Direction,
	size: number,
	children: GalleryNode[],
): GalleryNode => ({ direction, size, children });

const lane = (
	direction: Direction,
	indices: number[],
	sizes: number[],
	breadth: number,
) =>
	split(
		direction,
		breadth,
		indices.map((index, i) => leaf(index, sizes[i]!)),
	);

const shares = (weights: number[]) => {
	const total = sum(weights);
	const lifted = weights.map((weight) => Math.max(weight / total, MIN_SHARE));
	const excess = sum(lifted) - 1;
	const flexible = sum(lifted.filter((share) => share > MIN_SHARE));
	return lifted.map((share) =>
		share > MIN_SHARE ? share - (excess * share) / flexible : share,
	);
};

const single = (ratio: number): Album => ({
	width: ratio,
	height: 1,
	root: leaf(0, 1),
});

function pair(a: number, b: number): Album {
	const shapes = `${shapeOf(a)}-${shapeOf(b)}`;
	if (shapes === "wide-wide" && (a + b) / 2 > 1.4 && Math.abs(b - a) < 0.2) {
		const height = Math.min(1 / a, 1 / b, COMPACT_HEIGHT / 2);
		const root = lane("column", [0, 1], [height, height], 1);
		return { width: 1, height: height * 2, root };
	}
	if (shapes === "wide-wide" || shapes === "square-square") {
		const height = Math.min(0.5 / a, 0.5 / b, COMPACT_HEIGHT);
		return { width: 1, height, root: lane("row", [0, 1], [0.5, 0.5], height) };
	}
	const second = clamp(b / (a + b), 0.4, 1 - 1.5 * MIN_SHARE);
	const first = 1 - second;
	const height = Math.min(COMPACT_HEIGHT, first / a, second / b);
	return {
		width: 1,
		height,
		root: lane("row", [0, 1], [first, second], height),
	};
}

function triple(a: number, b: number, c: number): Album {
	if (shapeOf(a) === "narrow") {
		const height = COMPACT_HEIGHT;
		const lower = Math.min(height / 2, (height * b) / (b + c));
		const upper = height - lower;
		const right = clamp(Math.min(upper * b, lower * c), MIN_SHARE, 0.5);
		const left = Math.min(height * a, 1 - right);
		const side = lane("column", [1, 2], [upper, lower], right);
		return {
			width: left + right,
			height,
			root: split("row", height, [leaf(0, left), side]),
		};
	}
	const head = Math.min(1 / a, COMPACT_HEIGHT * HEAD_HEIGHT_SHARE);
	const tail = Math.min(COMPACT_HEIGHT - head, 0.5 / b, 0.5 / c);
	const bottom = lane("row", [1, 2], [0.5, 0.5], tail);
	return {
		width: 1,
		height: head + tail,
		root: split("column", 1, [leaf(0, head), bottom]),
	};
}

function quad(a: number, rest: number[]): Album {
	if (shapeOf(a) === "wide") {
		const head = Math.min(1 / a, COMPACT_HEIGHT * HEAD_HEIGHT_SHARE);
		const tail = Math.min(COMPACT_HEIGHT - head, 1 / sum(rest));
		const bottom = lane("row", [1, 2, 3], shares(rest), tail);
		return {
			width: 1,
			height: head + tail,
			root: split("column", 1, [leaf(0, head), bottom]),
		};
	}
	const height = COMPACT_HEIGHT;
	const inverse = rest.map((ratio) => 1 / ratio);
	const left = Math.min(height * a, 0.6);
	const right = Math.max(MIN_SHARE, Math.min(1 - left, height / sum(inverse)));
	const heights = shares(inverse).map((share) => share * height);
	const side = lane("column", [1, 2, 3], heights, right);
	return {
		width: left + right,
		height,
		root: split("row", height, [leaf(0, left), side]),
	};
}

const cropped = (ratios: number[]) => {
	const landscape = sum(ratios) / ratios.length > 1.1;
	return ratios.map((ratio) =>
		landscape ? clamp(ratio, 1, 2.75) : clamp(ratio, 2 / 3, 1),
	);
};

function* compositions(
	count: number,
	prefix: number[] = [],
): Generator<number[]> {
	if (count === 0) {
		yield prefix;
		return;
	}
	for (let take = 1; take <= Math.min(FEATURED_PER_ROW, count); take++) {
		yield* compositions(count - take, [...prefix, take]);
	}
}

const rowHeights = (ratios: number[], counts: number[]) => {
	let start = 0;
	return counts.map((count) => {
		const height = 1 / sum(ratios.slice(start, start + count));
		start += count;
		return height;
	});
};

const scoreOf = (counts: number[], heights: number[]) => {
	const cramped = Math.min(...heights) < MIN_SHARE ? 1.5 : 1;
	const topHeavy = counts.some((count, i) => i > 0 && counts[i - 1]! > count);
	return (
		Math.abs(sum(heights) - COMPLEX_HEIGHT) * cramped * (topHeavy ? 1.5 : 1)
	);
};

function rows(ratios: number[]): Album {
	const fitted = cropped(ratios);
	let best = {
		score: Infinity,
		counts: [] as number[],
		heights: [] as number[],
	};
	for (const counts of compositions(fitted.length)) {
		if (counts.length < 2 && fitted.length > 1) continue;
		const heights = rowHeights(fitted, counts);
		const score = scoreOf(counts, heights);
		if (score < best.score) best = { score, counts, heights };
	}
	let start = 0;
	const children = best.counts.map((count, i) => {
		const height = best.heights[i]!;
		const indices = Array.from({ length: count }, (_, k) => start + k);
		const widths = fitted.slice(start, start + count).map((r) => r * height);
		start += count;
		return lane("row", indices, widths, height);
	});
	return {
		width: 1,
		height: sum(best.heights),
		root: split("column", 1, children),
	};
}

const fit = (ratios: number[]) =>
	ratios.map((ratio) => clamp(ratio, NARROWEST, WIDEST));

const crampedIn = (ratios: number[], width: number) =>
	(width * Math.min(...ratios)) / sum(ratios) < MIN_CELL;

const heightCost = (height: number) => Math.log(height / ROW_TARGET) ** 2;

const lineCost = (ratios: number[], width: number) =>
	heightCost(width / sum(ratios)) + (crampedIn(ratios, width) ? CRAMPED : 0);

const widestLines = (ratios: number[]) => {
	const best = [Infinity];
	for (let end = 1; end <= ratios.length; end++) {
		best[end] = -Infinity;
		for (let take = 1; take <= Math.min(MAX_PER_ROW, end); take++) {
			const line = sum(ratios.slice(end - take, end));
			best[end] = Math.max(best[end]!, Math.min(best[end - take]!, line));
		}
	}
	return best[ratios.length]!;
};

const albumWidth = (bottleneck: number) =>
	Math.min(GALLERY_COLUMN, GALLERY_ROW_MAX * bottleneck);

const onScreen = (width: number, height: number, count: number) =>
	count <= MAX_PER_ALBUM && height > FIT_HEIGHT
		? (width * FIT_HEIGHT) / height
		: width;

interface Step {
	cost: number;
	take: number;
	previous: number;
}

function arrange(ratios: number[], width: number, weight: number) {
	const lowest = width / GALLERY_ROW_MAX - 1e-9;
	const steps: Step[][] = [[{ cost: 0, take: 0, previous: 0 }]];
	for (let end = 1; end <= ratios.length; end++) {
		const here: Step[] = (steps[end] = []);
		for (let take = 1; take <= Math.min(MAX_PER_ROW, end); take++) {
			const line = ratios.slice(end - take, end);
			if (sum(line) < lowest) continue;
			const height = width / sum(line) / ROW_TARGET;
			const own = lineCost(line, width) + weight * height;
			steps[end - take]!.forEach((step, previous) => {
				const cost = step.cost + own + (previous > take ? TOP_HEAVY : 0);
				if (cost < (here[take]?.cost ?? Infinity)) {
					here[take] = { cost, take, previous };
				}
			});
		}
	}
	const ends = steps[ratios.length]!;
	let last = ends.findIndex(Boolean);
	ends.forEach((step, take) => {
		if (step.cost < ends[last]!.cost) last = take;
	});
	const counts: number[] = [];
	for (let end = ratios.length; end > 0;) {
		const step = steps[end]![last]!;
		counts.unshift(step.take);
		end -= step.take;
		last = step.previous;
	}
	return counts;
}

const linesOf = (ratios: number[], counts: number[]) =>
	counts.map((count, i) => {
		const start = sum(counts.slice(0, i));
		return ratios.slice(start, start + count);
	});

function justify(ratios: number[], width: number, room = Infinity) {
	let counts: number[] = [];
	let lines: number[][] = [];
	for (const weight of HEIGHT_WEIGHTS) {
		counts = arrange(ratios, width, weight);
		lines = linesOf(ratios, counts);
		if (sum(lines.map((line) => width / sum(line))) <= room) break;
	}
	return {
		counts,
		cost: sum(lines.map((line) => lineCost(line, width))),
		height: sum(lines.map((line) => width / sum(line))),
	};
}

const lineNode = (indices: number[], ratios: number[], width: number) => {
	const height = width / sum(ratios);
	if (indices.length === 1) return leaf(indices[0]!, height);
	return lane(
		"row",
		indices,
		ratios.map((ratio) => ratio * height),
		height,
	);
};

const lineNodes = (
	ratios: number[],
	counts: number[],
	width: number,
	offset: number,
) =>
	linesOf(ratios, counts).map((line, i) => {
		const start = offset + sum(counts.slice(0, i));
		const indices = line.map((_, k) => start + k);
		return lineNode(indices, line, width);
	});

const stacked = (children: GalleryNode[]): Album => ({
	width: 1,
	height: sum(children.map((child) => child.size)),
	root:
		children.length === 1
			? { ...children[0]!, size: 1 }
			: split("column", 1, children),
});

function justified(ratios: number[]): Album {
	const fitted = fit(ratios);
	const width = albumWidth(widestLines(fitted));
	const room = fitted.length <= MAX_PER_ALBUM ? FIT_HEIGHT : Infinity;
	const { counts } = justify(fitted, width, room);
	return stacked(lineNodes(fitted, counts, 1, 0));
}

function* partitions(
	count: number,
	lines: number,
	prefix: number[] = [],
): Generator<number[]> {
	if (lines === 0) {
		if (count === 0) yield prefix;
		return;
	}
	for (let take = 1; take <= Math.min(SIDE_PER_ROW, count); take++) {
		yield* partitions(count - take, lines - 1, [...prefix, take]);
	}
}

interface Hero {
	width: number;
	cost: number;
	build: () => Album;
}

function hero(
	fitted: number[],
	bandRatio: number,
	head: (height: number) => GalleryNode,
	taken: number,
): Hero {
	const rest = fitted.slice(1 + taken);
	const width = Math.min(
		albumWidth(bandRatio),
		rest.length ? albumWidth(widestLines(rest)) : Infinity,
	);
	const band = width / bandRatio;
	const room = fitted.length <= MAX_PER_ALBUM ? FIT_HEIGHT - band : Infinity;
	const { counts, cost, height } = justify(rest, width, room);
	return {
		width: onScreen(width, band + height, fitted.length),
		cost: cost + Math.log(band / GALLERY_ROW_MAX) ** 2,
		build: () =>
			stacked([head(1 / bandRatio), ...lineNodes(rest, counts, 1, 1 + taken)]),
	};
}

const heroOnTop = (fitted: number[]) =>
	hero(fitted, fitted[0]!, (height) => leaf(0, height), 0);

function heroBeside(fitted: number[], counts: number[]): Hero | null {
	const [first] = fitted as [number];
	const taken = sum(counts);
	const side = fitted.slice(1, 1 + taken);
	const lines = linesOf(side, counts);
	const sideRatio = 1 / sum(lines.map((line) => 1 / sum(line)));
	const bandRatio = first + sideRatio;
	const result = hero(
		fitted,
		bandRatio,
		(height) =>
			split("row", height, [
				leaf(0, first * height),
				split(
					"column",
					sideRatio * height,
					lineNodes(side, counts, sideRatio * height, 1),
				),
			]),
		taken,
	);
	const sideWidth = (result.width * sideRatio) / bandRatio;
	return lines.some((line) => crampedIn(line, sideWidth)) ? null : result;
}

function featured(ratios: number[]): Album {
	const fitted = fit(ratios);
	let best = heroOnTop(fitted);
	const most = Math.min(SIDE_MAX, fitted.length - 1);
	for (let taken = 2; taken <= most; taken++) {
		for (const count of SIDE_LINES) {
			for (const counts of partitions(taken, count)) {
				const next = heroBeside(fitted, counts);
				if (!next) continue;
				const wider = Math.round(next.width) - Math.round(best.width);
				if (wider > 0 || (wider === 0 && next.cost < best.cost)) best = next;
			}
		}
	}
	return best.build();
}

function masonry(ratios: number[], count: number) {
	const width = 1 / count;
	const cells = ratios.map((ratio) => width / ratio);
	const heights = Array.from({ length: count }, () => 0);
	const placed = heights.map((): number[] => []);
	for (const [index, cell] of cells.entries()) {
		const shortest = heights.indexOf(Math.min(...heights));
		heights[shortest]! += cell;
		placed[shortest]!.push(index);
	}
	const tallest = Math.max(...heights);
	const capped = albumWidth(1 / Math.max(...cells));
	const shown = onScreen(capped, tallest * capped, ratios.length);
	const score =
		sum(cells.map((cell) => heightCost(cell * GALLERY_COLUMN))) / cells.length +
		Math.log(tallest / Math.min(...heights)) ** 2 +
		NARROWING * Math.log(GALLERY_COLUMN / shown) ** 2;
	const root = split(
		"row",
		tallest,
		placed.map((indices, column) => {
			const sizes = indices.map((index) => cells[index]!);
			const node = lane("column", indices, sizes, width);
			const fill = heights[column]! / tallest;
			return fill < 1 - STRETCH_LIMIT ? { ...node, fill } : node;
		}),
	);
	const shares = [...leafShares(root).values()];
	const band = Math.max(...shares.map((share) => share.height));
	return { score, album: { width: 1, height: tallest, root, band } };
}

function columns(ratios: number[]): Album {
	return [2, 3]
		.map((count) => masonry(ratios, count))
		.reduce((best, next) => (next.score < best.score ? next : best)).album;
}

function legacy(ratios: number[]): Album {
	const [a, b, c] = ratios as [number, number, number];
	if (ratios.some((r) => r > MAX_SIMPLE_RATIO)) return rows(ratios);
	if (ratios.length === 2) return pair(a, b);
	if (ratios.length === 3) return triple(a, b, c);
	return quad(a, ratios.slice(1));
}

function album(ratios: number[], layout: GalleryLayoutName): Album {
	if (ratios.length === 1) return single(ratios[0]!);
	if (layout === "featured") {
		return ratios.length <= 4 ? legacy(ratios) : featured(ratios);
	}
	if (layout === "columns" && ratios.length >= 3) return columns(ratios);
	return justified(ratios);
}

export const galleryLayouts = (count: number): GalleryLayoutName[] =>
	count < 2 ? [] : count < 3 ? ["featured"] : ["featured", "columns"];

export function layoutGallery(
	ratios: number[],
	layout: GalleryLayoutName = "rows",
): GalleryLayout | null {
	if (ratios.length === 0) return null;
	if (ratios.some((ratio) => !Number.isFinite(ratio) || ratio <= 0)) {
		throw new RangeError(`Invalid gallery aspect ratios: ${ratios.join(", ")}`);
	}
	const { width, height, root, band } = album(ratios, layout);
	return { ratio: width / height, band: band ?? tallestBand(root), root };
}

export const tallestBand = (node: GalleryNode, share = 1): number => {
	if ("index" in node || node.direction === "row") return share;
	const total = sum(node.children.map((child) => child.size));
	return Math.max(
		...node.children.map((child) =>
			tallestBand(child, (share * child.size) / total),
		),
	);
};

export type LeafShare = { width: number; height: number };

export const leafShares = (
	node: GalleryNode,
	share: LeafShare = { width: 1, height: 1 },
	shares = new Map<number, LeafShare>(),
): Map<number, LeafShare> => {
	if ("index" in node) return shares.set(node.index, share);
	const total = sum(node.children.map((child) => child.size));
	const fill = node.fill ?? 1;
	for (const child of node.children) {
		const part = (child.size / total) * fill;
		leafShares(
			child,
			node.direction === "row"
				? { width: share.width * part, height: share.height }
				: { width: share.width, height: share.height * part },
			shares,
		);
	}
	return shares;
};
