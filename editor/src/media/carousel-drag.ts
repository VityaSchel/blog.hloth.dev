import type { EditorView } from "prosemirror-view";
import { carouselAround, moveItem } from "./carousel";

const THRESHOLD = 6;

type Drag = {
	carouselPos: number;
	index: number;
	items: HTMLElement[];
	startX: number;
	startY: number;
	active: boolean;
	boundary: number;
	marker: HTMLElement | null;
};

const directItems = (row: Element) =>
	Array.from(row.children).filter(
		(child): child is HTMLElement =>
			child instanceof HTMLElement && child.matches("[data-component]"),
	);

const visibleBox = (item: HTMLElement) =>
	(
		item.querySelector(".img-container, video, .postkit-placeholder") ?? item
	).getBoundingClientRect();

const boundaryAt = (items: HTMLElement[], x: number) => {
	const index = items.findIndex((item) => {
		const box = visibleBox(item);
		return x < box.left + box.width / 2;
	});
	return index < 0 ? items.length : index;
};

const markerX = (items: HTMLElement[], boundary: number) => {
	const before = boundary > 0 ? visibleBox(items[boundary - 1]) : null;
	const after = boundary < items.length ? visibleBox(items[boundary]) : null;
	if (before && after) return (before.right + after.left) / 2;
	return before ? before.right + 12 : after!.left - 12;
};

const placeMarker = (drag: Drag) => {
	const marker = (drag.marker ??= Object.assign(document.createElement("div"), {
		className:
			"postkit-carousel-marker pointer-events-none fixed z-50 w-0.5 -translate-x-1/2 rounded-full bg-ring",
	}));
	if (!marker.isConnected) document.body.append(marker);
	const box = visibleBox(
		drag.items[Math.min(drag.boundary, drag.items.length - 1)],
	);
	Object.assign(marker.style, {
		left: `${markerX(drag.items, drag.boundary)}px`,
		top: `${box.top}px`,
		height: `${box.height}px`,
	});
};

export const carouselDrag = (view: EditorView) => {
	let drag: Drag | null = null;

	const end = () => {
		drag?.marker?.remove();
		drag?.items[drag.index]?.style.removeProperty("opacity");
		document.documentElement.style.removeProperty("cursor");
		drag = null;
	};

	const down = (event: PointerEvent) => {
		if (event.button !== 0 || !(event.target instanceof Element)) return;
		const item = event.target.closest("[data-component]");
		const row = item?.parentElement;
		if (!item || !row || !(item instanceof HTMLElement)) return;
		if (
			row.closest("[data-component]")?.getAttribute("data-component") !==
			"Carousel"
		)
			return;
		const pos = view.posAtDOM(item, 0);
		const carousel = carouselAround(view.state.doc, pos);
		const items = directItems(row);
		if (!carousel || items.length < 2) return;
		drag = {
			carouselPos: carousel.pos,
			index: items.indexOf(item),
			items,
			startX: event.clientX,
			startY: event.clientY,
			active: false,
			boundary: items.indexOf(item),
			marker: null,
		};
	};

	const move = (event: PointerEvent) => {
		if (!drag) return;
		const distance = Math.hypot(
			event.clientX - drag.startX,
			event.clientY - drag.startY,
		);
		if (!drag.active && distance < THRESHOLD) return;
		drag.active = true;
		drag.items[drag.index].style.opacity = "0.4";
		document.documentElement.style.cursor = "grabbing";
		drag.boundary = boundaryAt(drag.items, event.clientX);
		placeMarker(drag);
	};

	const up = () => {
		if (!drag?.active) return end();
		const { index, boundary, carouselPos } = drag;
		end();
		const target = boundary > index ? boundary - 1 : boundary;
		const carousel = carouselAround(view.state.doc, carouselPos + 1);
		if (!carousel || target === index) return;
		const tr = moveItem(view.state, carousel, index, target - index);
		if (tr) view.dispatch(tr);
	};

	const key = (event: KeyboardEvent) => {
		if (drag?.active && event.key === "Escape") end();
	};

	view.dom.addEventListener("pointerdown", down, true);
	window.addEventListener("pointermove", move);
	window.addEventListener("pointerup", up);
	window.addEventListener("keydown", key, true);
	return () => {
		end();
		view.dom.removeEventListener("pointerdown", down, true);
		window.removeEventListener("pointermove", move);
		window.removeEventListener("pointerup", up);
		window.removeEventListener("keydown", key, true);
	};
};
