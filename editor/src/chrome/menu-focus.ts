import type { EditorView } from "prosemirror-view";

const ROWS =
	"[role^='menuitem']:not([aria-disabled='true']):not([data-disabled])";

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

export const pointRect = (
	view: EditorView,
	point: { x: number; y: number },
) => ({
	contextElement: view.dom,
	getBoundingClientRect: () => new DOMRect(point.x, point.y, 0, 0),
});

export const menuFocus = (
	view: EditorView,
	content: () => HTMLElement | null,
	keyboard: () => boolean,
) => {
	let reopened = false;
	return {
		open: (event: Event) => {
			event.preventDefault();
			reopened = true;
			const root = content();
			if (!root) return;
			const row = keyboard() ? root.querySelector<HTMLElement>(ROWS) : null;
			(row ?? root).focus({ preventScroll: true });
		},
		close: (event: Event) => {
			event.preventDefault();
			reopened = false;
			const root = content();
			queueMicrotask(() => {
				if (reopened || view.isDestroyed) return;
				const { activeElement, body } = view.dom.ownerDocument;
				const elsewhere =
					activeElement &&
					activeElement !== body &&
					!root?.contains(activeElement);
				if (!elsewhere) view.focus();
			});
		},
	};
};
