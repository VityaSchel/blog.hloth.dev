const MAX = 160;
const OFFSET = 8;
const STACK = 3;

const PREVIEW =
	"postkit-item-preview pointer-events-none fixed top-0 left-0 z-(--postkit-z-popover) select-none";
const MARKER =
	"postkit-carousel-marker pointer-events-none fixed z-(--postkit-z-popover) w-0.5 -translate-x-1/2 rounded-full bg-ring";

const mediaOf = (item: HTMLElement) =>
	item.querySelector<HTMLImageElement | HTMLVideoElement>("img, video");

const sourceOf = (media: HTMLImageElement | HTMLVideoElement | null) =>
	media instanceof HTMLImageElement
		? media.currentSrc || media.src
		: (media?.poster ?? "");

const fitted = (item: HTMLElement) => {
	const box = (mediaOf(item) ?? item).getBoundingClientRect();
	const scale = Math.min(1, MAX / Math.max(box.width, box.height, 1));
	return { width: box.width * scale, height: box.height * scale };
};

const card = (item: HTMLElement, depth: number) => {
	const { width, height } = fitted(item);
	const shot = document.createElement("div");
	shot.className =
		"absolute overflow-hidden rounded-lg bg-muted bg-cover bg-center shadow-md ring-1 ring-border";
	Object.assign(shot.style, {
		width: `${width}px`,
		height: `${height}px`,
		left: `${depth * 6}px`,
		top: `${depth * 6}px`,
		backgroundImage: `url("${sourceOf(mediaOf(item)).replace(/"/g, "%22")}")`,
	});
	return { shot, width: width + depth * 6, height: height + depth * 6 };
};

const chip = (count: number) => {
	const badge = document.createElement("span");
	badge.className =
		"absolute -top-2 -right-2 rounded-full bg-primary px-2 text-xs/5 font-medium text-primary-foreground shadow-sm";
	badge.textContent = `${count} items`;
	return badge;
};

export const dragPreview = (items: HTMLElement[]) => {
	const root = document.createElement("div");
	root.className = PREVIEW;
	root.setAttribute("aria-hidden", "true");
	root.dataset.postkitItemPreview = String(items.length);
	const cards = items
		.slice(0, STACK)
		.map((item, depth) => card(item, depth))
		.reverse();
	for (const { shot } of cards) root.append(shot);
	root.style.width = `${Math.max(...cards.map((each) => each.width))}px`;
	root.style.height = `${Math.max(...cards.map((each) => each.height))}px`;
	root.style.opacity = "0.85";
	if (items.length > 1) root.append(chip(items.length));
	document.body.append(root);
	return {
		move: (x: number, y: number) => {
			root.style.transform = `translate(${x + OFFSET}px, ${y + OFFSET}px)`;
		},
		remove: () => root.remove(),
	};
};

export type MarkerSpot = { x: number; top: number; height: number };

export const dropMarker = () => {
	let marker: HTMLElement | null = null;
	return {
		show: (spot: MarkerSpot | null) => {
			if (!spot) return marker?.remove();
			marker ??= Object.assign(document.createElement("div"), {
				className: MARKER,
			});
			if (!marker.isConnected) document.body.append(marker);
			Object.assign(marker.style, {
				left: `${spot.x}px`,
				top: `${spot.top}px`,
				height: `${spot.height}px`,
			});
		},
		remove: () => marker?.remove(),
	};
};
