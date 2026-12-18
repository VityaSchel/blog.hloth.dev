import { NodeSelection, type Transaction } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { dropPlacements } from "../chrome/drop-rules";
import { gapLocator, type LocatedGap } from "../chrome/drop-cache";
import { paintDropLine } from "../plugins/drop-line";
import { afterPaint, DEFER_CHROME } from "../plugins/after-paint";
import { rememberDrop } from "../plugins/drop-selection";
import { cellMedia } from "../nodeviews/gallery-cells";
import { albumAt } from "./carousel";
import { pickedFor, takeCollapse } from "./item-pick";
import { dragPreview, dropMarker } from "./drag-preview";
import {
	albumTarget,
	inColumn,
	itemElements,
	offscreen,
	type ItemTarget,
} from "./item-drop-target";
import { dropItemsBetween, moveItemsInto, type Picked } from "./item-transfer";

const THRESHOLD = 6;
const EDGE = 48;
const SPEED = 12;
const ALBUM = '[data-component="Carousel"], [data-component="Gallery"]';

type Press = {
	doc: PmNode;
	picked: Picked;
	dragged: HTMLElement[];
	start: [number, number];
	at: [number, number];
	active: boolean;
	target: ItemTarget | null;
	locate: ((x: number, y: number) => LocatedGap | null) | null;
	preview: ReturnType<typeof dragPreview> | null;
	scroll: number | null;
};

const modified = (event: PointerEvent) =>
	event.shiftKey || event.metaKey || event.ctrlKey || event.altKey;

const dimmed = (item: HTMLElement) => cellMedia(item) ?? item;

const inText = (view: EditorView, target: Element) => {
	try {
		return view.state.doc.resolve(view.posAtDOM(target, 0)).parent.isTextblock;
	} catch {
		return false;
	}
};

export const dropOf = (
	view: EditorView,
	picked: Picked,
	target: ItemTarget,
): Transaction | null =>
	target.kind === "album"
		? moveItemsInto(view.state, picked, target.album, target.boundary)
		: dropItemsBetween(view.state, picked, target.gap.gap.placement);

export const itemDrag = (view: EditorView) => {
	let press: Press | null = null;
	const marker = dropMarker();

	const end = () => {
		if (press?.scroll) cancelAnimationFrame(press.scroll);
		press?.preview?.remove();
		for (const item of press?.dragged ?? [])
			dimmed(item).style.removeProperty("opacity");
		marker.remove();
		if (press?.active) paintDropLine(null);
		document.documentElement.style.removeProperty("cursor");
		press = null;
	};

	const aim = (active: Press) => {
		const [x, y] = active.at;
		active.preview?.move(x, y);
		const album = albumTarget(view, x, y, active.picked.album);
		const gap = album || !inColumn(view, x, y) ? null : active.locate?.(x, y);
		active.target = album ?? (gap ? { kind: "gap", gap } : null);
		marker.show(album?.kind === "album" ? album.spot : null);
		paintDropLine(
			gap
				? { rect: gap.rect, placement: gap.gap.placement, mode: "insert" }
				: null,
		);
	};

	const scroll = () => {
		const active = press;
		if (!active?.active) return;
		const y = active.at[1];
		const speed = y < EDGE ? -SPEED : y > innerHeight - EDGE ? SPEED : 0;
		active.scroll = null;
		if (!speed) return;
		window.scrollBy(0, speed);
		aim(active);
		active.scroll = requestAnimationFrame(scroll);
	};

	const down = (event: PointerEvent) => {
		end();
		if (event.button !== 0 || modified(event)) return;
		const target = event.target instanceof Element ? event.target : null;
		const host = target?.closest(ALBUM);
		if (!(host instanceof HTMLElement) || !view.dom.contains(host)) return;
		if (inText(view, target!)) return;
		let album;
		try {
			album = albumAt(view.state.doc, view.posAtDOM(host, 0));
		} catch {
			return;
		}
		if (!album) return;
		const items = itemElements(view, album);
		const index = items.findIndex((item) => item.contains(target));
		if (index < 0) return;
		const picked = pickedFor(view.state, album, index);
		const point: [number, number] = [event.clientX, event.clientY];
		press = {
			doc: view.state.doc,
			picked,
			dragged: picked.indices.map((each) => items[each]).filter(Boolean),
			start: point,
			at: point,
			active: false,
			target: null,
			locate: null,
			preview: null,
			scroll: null,
		};
	};

	const start = (active: Press) => {
		active.active = true;
		takeCollapse(view);
		for (const item of active.dragged) dimmed(item).style.opacity = "0.4";
		document.documentElement.style.cursor = "grabbing";
		active.preview = dragPreview(active.dragged.map(dimmed));
		const placements = dropPlacements(view.state.doc, active.picked.album.pos);
		active.locate = gapLocator(view, placements, () => {});
	};

	const move = (event: PointerEvent) => {
		const active = press;
		if (!active || offscreen(event)) return;
		active.at = [event.clientX, event.clientY];
		const [x0, y0] = active.start;
		if (!active.active) {
			if (Math.hypot(event.clientX - x0, event.clientY - y0) < THRESHOLD)
				return;
			start(active);
		}
		aim(active);
		active.scroll ??= requestAnimationFrame(scroll);
	};

	const up = () => {
		const active = press;
		if (!active?.active) {
			end();
			const pos = takeCollapse(view);
			if (pos !== null && pos < view.state.doc.content.size)
				view.dispatch(
					view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)),
				);
			return;
		}
		const { target, picked, doc } = active;
		end();
		if (!target || view.state.doc !== doc) return;
		const tr = dropOf(view, picked, target);
		if (!tr) return;
		view.dispatch(tr.setMeta(DEFER_CHROME, true));
		rememberDrop(view);
		afterPaint(() => view.focus());
	};

	const key = (event: KeyboardEvent) => {
		if (!press?.active || event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		end();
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
