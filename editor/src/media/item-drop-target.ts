import type { EditorView } from "prosemirror-view";
import type { LocatedGap } from "../chrome/drop-cache";
import { GUTTER } from "../chrome/hover";
import { albumAt, GALLERY, itemPositions, type AlbumRef } from "./carousel";
import { gridSpot } from "./grid-boundary";
import type { MarkerSpot } from "./drag-preview";

export type ItemTarget =
	| { kind: "album"; album: AlbumRef; boundary: number; spot: MarkerSpot }
	| { kind: "gap"; gap: LocatedGap };

const ALBUM = '[data-component="Carousel"], [data-component="Gallery"]';

export const visibleBox = (item: HTMLElement) =>
	(
		item.querySelector(".img-container, video, .postkit-placeholder") ?? item
	).getBoundingClientRect();

export const itemElements = (view: EditorView, album: AlbumRef) =>
	itemPositions(album).flatMap((pos) => {
		const dom = view.nodeDOM(pos);
		return dom instanceof HTMLElement ? [dom] : [];
	});

const stripSpot = (items: HTMLElement[], x: number) => {
	const boxes = items.map(visibleBox);
	const found = boxes.findIndex((box) => x < box.left + box.width / 2);
	const boundary = found < 0 ? boxes.length : found;
	const before = boundary > 0 ? boxes[boundary - 1] : null;
	const after = boundary < boxes.length ? boxes[boundary] : null;
	const box = after ?? before!;
	const spotX =
		before && after
			? (before.right + after.left) / 2
			: before
				? before.right + 12
				: after!.left - 12;
	return { boundary, spot: { x: spotX, top: box.top, height: box.height } };
};

const albumUnder = (view: EditorView, x: number, y: number) => {
	const hit = document.elementFromPoint(x, y)?.closest(ALBUM);
	if (!(hit instanceof HTMLElement) || !view.dom.contains(hit)) return null;
	if (!hit.classList.contains("postkit-component")) return null;
	try {
		return albumAt(view.state.doc, view.posAtDOM(hit, 0));
	} catch {
		return null;
	}
};

const targetIn = (
	view: EditorView,
	album: AlbumRef,
	x: number,
	y: number,
): ItemTarget | null => {
	const items = itemElements(view, album);
	if (!items.length) return null;
	if (album.node.type.name !== GALLERY)
		return { kind: "album", album, ...stripSpot(items, x) };
	const spot = gridSpot(items.map(visibleBox), x, y);
	if (!spot) return null;
	const { boundary, ...marker } = spot;
	return { kind: "album", album, boundary, spot: marker };
};

const alongside = (view: EditorView, album: AlbumRef, y: number) => {
	const dom = view.nodeDOM(album.pos);
	if (!(dom instanceof HTMLElement)) return false;
	const box = dom.getBoundingClientRect();
	return y >= box.top && y <= box.bottom;
};

export const albumTarget = (
	view: EditorView,
	x: number,
	y: number,
	source: AlbumRef,
): ItemTarget | null => {
	const album = albumUnder(view, x, y);
	if (album) return targetIn(view, album, x, y);
	return alongside(view, source, y) ? targetIn(view, source, x, y) : null;
};

export const offscreen = ({ clientX: x, clientY: y }: PointerEvent) =>
	x < 0 || y < 0 || x > innerWidth || y > innerHeight;

export const inColumn = (view: EditorView, x: number, y: number) => {
	const box = view.dom.getBoundingClientRect();
	return (
		x >= box.left - GUTTER && x <= box.right && y >= box.top && y <= box.bottom
	);
};
