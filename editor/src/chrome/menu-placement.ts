import type { EditorView } from "prosemirror-view";
export { placeMenu, pointAnchor } from "./menu-position";

const MENU_WIDTH = 208;
const MENU_HEIGHT = 300;

export const MENU_GAP = 8;

const gutterFits = (handle: HTMLElement | null) => {
	const right = handle?.getBoundingClientRect().right;
	return !right || right >= MENU_WIDTH + 2 * MENU_GAP;
};

const belowTarget = (view: EditorView, pos: number) => {
	const dom = view.nodeDOM(pos);
	const section = view.dom.querySelector("section[data-footnotes]");
	const target = section?.contains(dom) ? section : dom;
	return target instanceof Element ? target : null;
};

const bottomLeft = (target: Element) => {
	const rect = target.getBoundingClientRect();
	return new DOMRect(rect.left, rect.bottom, 0, 0);
};

const belowBlock = (
	view: EditorView,
	pos: number,
	anchor: HTMLElement | null,
) => ({
	contextElement: view.dom,
	getBoundingClientRect: () => {
		const target = belowTarget(view, pos);
		const box = target?.getBoundingClientRect();
		if (target && box && box.height <= window.innerHeight / 2)
			return bottomLeft(target);
		return anchor?.getBoundingClientRect() ?? new DOMRect();
	},
});

type Measurable = { getBoundingClientRect: () => DOMRect };

export const makeRoomBelow = (anchor: Measurable, height = MENU_HEIGHT) => {
	const { bottom } = anchor.getBoundingClientRect();
	const missing = bottom + MENU_GAP + height + MENU_GAP - window.innerHeight;
	if (missing > 0) window.scrollBy({ top: missing, behavior: "instant" });
};

type Offset = { x: number; y: number; width: number; height: number };

const liveBox = (element: Element | null) =>
	element?.isConnected ? element.getBoundingClientRect() : null;

const heldBeside = (
	source: Measurable | null,
	reference: Element | null,
	contextElement: Element,
) => {
	if (!source) return null;
	let held: Offset | null = null;
	return {
		contextElement,
		release: () => void (held = null),
		getBoundingClientRect: () => {
			const origin = liveBox(reference);
			if (!origin) return source.getBoundingClientRect();
			if (!held) {
				const box = source.getBoundingClientRect();
				held = {
					x: box.x - origin.x,
					y: box.y - origin.y,
					width: box.width,
					height: box.height,
				};
			}
			return new DOMRect(
				origin.x + held.x,
				origin.y + held.y,
				held.width,
				held.height,
			);
		},
	};
};

export const blockMenuAnchor = (
	view: EditorView,
	pos: number,
	anchor: HTMLElement | null,
) => {
	const wide = gutterFits(anchor);
	const below = belowBlock(view, pos, anchor);
	const held = heldBeside(wide ? anchor : below, anchor, view.dom);
	return { wide, below, held };
};

const NO_FLIP = 100_000;

export const pinnedPadding = (side: "top" | "bottom") => ({
	top: MENU_GAP,
	right: MENU_GAP,
	bottom: MENU_GAP,
	left: MENU_GAP,
	[side]: -NO_FLIP,
});

export const returnFocus = (view: EditorView, frames = 4) => {
	const settle = (left: number) =>
		requestAnimationFrame(() => {
			if (view.isDestroyed) return;
			const { activeElement, body } = view.dom.ownerDocument;
			if (!activeElement || activeElement === body) view.focus();
			else if (left > 0) settle(left - 1);
		});
	settle(frames);
};

const watched = new WeakSet<Document>();
let blurring = false;

const watchBlur = (root: Document) => {
	if (watched.has(root)) return;
	watched.add(root);
	const blur = () => {
		blurring = true;
		setTimeout(() => (blurring = false));
	};
	root.addEventListener("blur", blur, true);
};

export const refocusEditor = (view: EditorView) => {
	watchBlur(view.dom.ownerDocument);
	return (event: Event) => {
		event.preventDefault();
		if (blurring) returnFocus(view, 0);
		else view.focus();
	};
};

export const steadyMenuFocus = (
	view: EditorView,
	content: () => HTMLElement | null,
	onOpen: () => void,
) => {
	let reopened = false;
	return {
		open: (event: Event) => {
			event.preventDefault();
			reopened = true;
			onOpen();
			const root = content();
			if (!root || root.contains(root.ownerDocument.activeElement)) return;
			root
				.querySelector<HTMLElement>('[role="menuitem"]')
				?.focus({ preventScroll: true });
		},
		close: (event: Event) => {
			event.preventDefault();
			reopened = false;
			queueMicrotask(() => reopened || view.focus());
		},
	};
};
