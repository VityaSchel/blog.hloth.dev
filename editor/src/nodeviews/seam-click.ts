import type { EditorView } from "prosemirror-view";

const ROOTS = ".postkit-component, .postkit-component-inline";
const SLOT = "[data-postkit-slot]";
const INLINE_SLOT = "[data-postkit-inline-slot]";
const SEAM = 1;

type Box = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

const contains = (box: Box, x: number, y: number, margin = 0) =>
	x >= box.left - margin &&
	x <= box.right + margin &&
	y >= box.top - margin &&
	y <= box.bottom + margin;

const ownSlot = (root: Element) => {
	const inline = root.matches(".postkit-component-inline");
	const owner = inline ? ".postkit-component-inline" : ".postkit-component";
	return Array.from(root.querySelectorAll(inline ? INLINE_SLOT : SLOT)).find(
		(slot) => slot.parentElement?.closest(owner) === root,
	);
};

const inSeam = (root: Element, x: number, y: number, strict: boolean) => {
	const box = root.getBoundingClientRect();
	if (!contains(box, x, y, SEAM) || (strict && contains(box, x, y)))
		return false;
	const slot = ownSlot(root);
	return !slot || !contains(slot.getBoundingClientRect(), x, y);
};

const pressedSlot = (view: EditorView, target: EventTarget | null) =>
	target instanceof Element &&
	target !== view.dom &&
	target.matches(SLOT) &&
	view.dom.contains(target)
		? target
		: null;

export const seamRoot = (view: EditorView, event: MouseEvent) => {
	if (event.button !== 0) return null;
	const slot = pressedSlot(view, event.target);
	const scope = event.target === view.dom ? view.dom : slot;
	if (!scope) return null;
	return (
		Array.from(scope.querySelectorAll(ROOTS)).findLast((root) =>
			inSeam(root, event.clientX, event.clientY, scope === view.dom),
		) ?? null
	);
};
