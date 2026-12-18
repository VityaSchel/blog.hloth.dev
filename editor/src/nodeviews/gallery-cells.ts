const ITEM = "data-postkit-item";
const REVEAL = "data-postkit-reveal";
const CELL = ".gallery-cell";
const ALBUM = ".gallery-album";
const PLACED = "postkitCell";

const looksSelected = (item: Element) =>
	item.classList.contains("is-selected") ||
	item.classList.contains("is-picked");

type Corner = [side: "left" | "right", edge: "top" | "bottom"];

const CORNERS: Corner[] = [
	["left", "top"],
	["right", "top"],
	["right", "bottom"],
	["left", "bottom"],
];

const TOUCHING = 1;

export const markItem = (html: string, index: number) => {
	const template = document.createElement("template");
	template.innerHTML = html;
	for (const child of Array.from(template.content.children))
		child.setAttribute(ITEM, String(index));
	return template.innerHTML;
};

const itemElement = (gallery: Element, index: string | number) =>
	gallery.querySelector<HTMLElement>(`[${ITEM}="${index}"]`);

export const cellMedia = (element: Element | null) => {
	if (!(element instanceof HTMLElement)) return null;
	const index = element.dataset[PLACED];
	const gallery = element.closest('[data-component="Gallery"]');
	return index === undefined || !gallery ? null : itemElement(gallery, index);
};

const radii = (cell: Element, box: DOMRect) => {
	const own = getComputedStyle(cell).borderTopLeftRadius || "0px";
	const album = cell.closest(ALBUM);
	if (!album) return own;
	const frame = album.getBoundingClientRect();
	const outer = getComputedStyle(album).borderTopLeftRadius || own;
	return CORNERS.map(([side, edge]) =>
		Math.abs(frame[side] - box[side]) < TOUCHING &&
		Math.abs(frame[edge] - box[edge]) < TOUCHING
			? outer
			: own,
	).join(" ");
};

const place = (gallery: HTMLElement, item: HTMLElement, index: number) => {
	const media = itemElement(gallery, index);
	media?.toggleAttribute(REVEAL, looksSelected(item));
	const cell = media?.closest(CELL) ?? media;
	if (!cell) {
		delete item.dataset[PLACED];
		return;
	}
	const frame = gallery.getBoundingClientRect();
	const box = cell.getBoundingClientRect();
	item.dataset[PLACED] = String(index);
	Object.assign(item.style, {
		left: `${box.left - frame.left - gallery.clientLeft}px`,
		top: `${box.top - frame.top - gallery.clientTop}px`,
		width: `${box.width}px`,
		height: `${box.height}px`,
		borderRadius: radii(cell, box),
	});
};

export const revealCell = (item: HTMLElement) =>
	cellMedia(item)?.toggleAttribute(REVEAL, looksSelected(item));

export const itemsOf = (slot: Element) =>
	Array.from(slot.children).filter(
		(child): child is HTMLElement =>
			child instanceof HTMLElement && child.matches("[data-component]"),
	);

export const placeCells = (gallery: HTMLElement, slot: Element) =>
	itemsOf(slot).forEach((item, index) => place(gallery, item, index));

export const watchCells = (
	gallery: HTMLElement,
	slot: Element,
	place: () => void,
) => {
	const resize = new ResizeObserver(place);
	const children = new MutationObserver(place);
	resize.observe(gallery);
	children.observe(slot, { childList: true });
	return () => {
		resize.disconnect();
		children.disconnect();
	};
};
