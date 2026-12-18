import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { contentColumn } from "../../chrome/column";
import { fieldToFocus } from "../../nodeviews/placeholder";
import { focusablesIn } from "../regions/focus-regions";
import {
	inspectorPlacement,
	revealDelta,
	type Box,
	type Placement,
} from "./inspector-layout";
import { guardPresses, PANEL } from "./press-guard";
import { setSheetInset } from "./sheet-inset.svelte";

const boxOf = (rect: DOMRect | undefined): Box =>
	rect
		? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }
		: { top: 0, bottom: 0, left: 0, right: 0 };

export const frameTicks = (view: EditorView) => {
	const state = $state({ tick: 0 });
	$effect(() => {
		const win = view.dom.ownerDocument.defaultView;
		if (!win) return;
		let frame = 0;
		const bump = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => (state.tick += 1));
		};
		win.addEventListener("scroll", bump, { passive: true, capture: true });
		win.addEventListener("resize", bump);
		return () => {
			cancelAnimationFrame(frame);
			win.removeEventListener("scroll", bump, { capture: true });
			win.removeEventListener("resize", bump);
		};
	});
	return () => state.tick;
};

export const measurePlacement = (
	view: EditorView,
	element: HTMLElement | null,
	panelHeight: number,
): Placement => {
	const doc = view.dom.ownerDocument;
	return inspectorPlacement({
		viewport: {
			width: doc.documentElement.clientWidth,
			height: doc.defaultView?.innerHeight ?? 0,
		},
		column: contentColumn(view),
		block: boxOf(element?.getBoundingClientRect()),
		panelHeight,
		fullBleed: Boolean(element?.closest(".full-bleed")),
	});
};

const trackInset = (element: HTMLElement) => {
	const owner = element.ownerDocument;
	const observer = new ResizeObserver(() =>
		setSheetInset(owner, element.getBoundingClientRect().height),
	);
	observer.observe(element);
	setSheetInset(owner, element.getBoundingClientRect().height);
	return () => {
		observer.disconnect();
		setSheetInset(owner, 0);
	};
};

export const watchPanel = (
	panel: () => HTMLElement | null,
	sheet: () => boolean,
) => {
	$effect(() => {
		const root = panel();
		if (root && sheet()) return trackInset(root);
	});
	$effect(() => {
		const root = panel();
		if (root?.matches(PANEL)) return guardPresses(root);
	});
};

export const focusInto = (
	root: HTMLElement,
	node: PmNode,
	block: HTMLElement | null,
	sheet: boolean,
	keep: string | null = null,
) => {
	const win = root.ownerDocument.defaultView;
	if (sheet && block && win) {
		const delta = revealDelta({
			viewportHeight: win.innerHeight,
			block: block.getBoundingClientRect(),
			inset: root.getBoundingClientRect().height,
		});
		if (delta) win.scrollBy({ top: delta, behavior: "instant" });
	}
	const kept = keep ? root.ownerDocument.getElementById(keep) : null;
	if (kept && root.contains(kept)) return kept.focus({ preventScroll: true });
	const body =
		root.querySelector<HTMLElement>("[data-slot=inspector-body]") ?? root;
	const enabled = (control: HTMLElement | null | undefined) =>
		control && control.getAttribute("aria-disabled") !== "true"
			? control
			: undefined;
	const field =
		enabled(fieldToFocus(body, node)) ??
		focusablesIn(body).find(
			(control) => control !== body && enabled(control),
		) ??
		focusablesIn(root).find((control) => control !== root);
	field?.focus({ preventScroll: true });
};

export const onNarrowed = (form: () => string, narrowed: () => void) => {
	let last: string | null = null;
	$effect(() => {
		const next = form();
		if (last === "side" && next === "sheet") narrowed();
		last = next;
	});
};
