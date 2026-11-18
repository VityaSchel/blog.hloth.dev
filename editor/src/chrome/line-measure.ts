import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { inHiddenCopy } from "./hidden-copy";

type Measured = { width: number; offset: number };

const cache = new WeakMap<PmNode, Measured>();

const MARKER =
	"display:inline-block;width:0;height:0;padding:0;border:0;margin:0";

const marker = (align: "top" | "bottom") => {
	const span = document.createElement("span");
	span.style.cssText = `${MARKER};vertical-align:${align}`;
	return span;
};

const offsetInCopy = (view: EditorView, element: Element) => {
	const top = marker("top");
	const bottom = marker("bottom");
	return inHiddenCopy(
		view,
		element,
		(target) => target.prepend(top, bottom),
		(target) => {
			const line =
				(top.getBoundingClientRect().top +
					bottom.getBoundingClientRect().bottom) /
				2;
			return line - target.getBoundingClientRect().top;
		},
	);
};

export const measuredLineCenter = (
	view: EditorView,
	node: PmNode,
	element: Element,
): number | null => {
	const box = element.getBoundingClientRect();
	const known = cache.get(node);
	if (known && Math.abs(known.width - box.width) < 0.5)
		return box.top + known.offset;
	const offset = offsetInCopy(view, element);
	if (offset === null || !Number.isFinite(offset)) return null;
	cache.set(node, { width: box.width, offset });
	return box.top + offset;
};
