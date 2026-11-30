export type Rect = { left: number; top: number; right: number; bottom: number };

export const px = (value: string) => parseFloat(value) || 0;

export const contentBox = (element: Element): Rect => {
	const box = element.getBoundingClientRect();
	const style = getComputedStyle(element);
	return {
		left: box.left + px(style.borderLeftWidth) + px(style.paddingLeft),
		right: box.right - px(style.borderRightWidth) - px(style.paddingRight),
		top: box.top + px(style.borderTopWidth) + px(style.paddingTop),
		bottom: box.bottom - px(style.borderBottomWidth) - px(style.paddingBottom),
	};
};

export const relativeRect = (box: Rect, frame: Rect): Rect => ({
	left: box.left - frame.left,
	top: box.top - frame.top,
	right: box.right - frame.left,
	bottom: box.bottom - frame.top,
});

export const unionRect = (a: Rect, b: Rect): Rect => ({
	left: Math.min(a.left, b.left),
	top: Math.min(a.top, b.top),
	right: Math.max(a.right, b.right),
	bottom: Math.max(a.bottom, b.bottom),
});

export const frameMeasurable = (
	rect: () => Rect | null | undefined,
	frame: () => Element | null | undefined,
) => {
	let last: Rect = { left: 0, top: 0, right: 0, bottom: 0 };
	return {
		getBoundingClientRect: () => {
			const origin = frame()?.getBoundingClientRect();
			const box = (last = rect() ?? last);
			return new DOMRect(
				(origin?.left ?? 0) + box.left,
				(origin?.top ?? 0) + box.top,
				box.right - box.left,
				box.bottom - box.top,
			);
		},
	};
};

export const lineHeightOf = (element: Element) =>
	parseFloat(getComputedStyle(element).lineHeight) || 24;

export function* textRects(root: Element, accept: (node: Text) => boolean) {
	const owner = root.ownerDocument;
	const walker = owner.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	const range = owner.createRange();
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const text = node as Text;
		if (!/\S/.test(text.data) || !accept(text)) continue;
		range.selectNodeContents(text);
		for (const rect of Array.from(range.getClientRects()))
			if (rect.height > 0) yield rect;
	}
}

export const firstTextLine = (element: Element): DOMRect | null =>
	textRects(
		element,
		(node) => !node.parentElement?.closest("[data-postkit-chrome]"),
	).next().value ?? null;

type FramedView = { dom: Element; nodeDOM: (pos: number) => Node | null };

export const frameBox = (view: FramedView) =>
	(view.dom.parentElement?.parentElement ?? view.dom).getBoundingClientRect();

export const nodeRect = (
	view: FramedView,
	pos: number,
	frame: DOMRect,
): Rect | null => {
	const dom = view.nodeDOM(pos);
	return dom instanceof Element
		? relativeRect(dom.getBoundingClientRect(), frame)
		: null;
};

const MEDIA = new Set(["IMG", "IFRAME", "VIDEO", "PICTURE", "CANVAS", "TABLE"]);

const PAINT_DEPTH = 4;

const paints = (element: Element) => {
	if (MEDIA.has(element.tagName)) return true;
	const style = getComputedStyle(element);
	return (
		parseFloat(style.borderTopWidth) > 0 ||
		!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor)
	);
};

const paintedTop = (element: Element, depth: number): number | null => {
	const box = element.getBoundingClientRect();
	if (box.height <= 0) return null;
	if (paints(element)) return box.top;
	if (depth === 0) return null;
	const tops = Array.from(element.children)
		.filter((child) => !child.hasAttribute("data-postkit-chrome"))
		.map((child) => paintedTop(child, depth - 1))
		.filter((top): top is number => top !== null);
	return tops.length ? Math.min(...tops) : null;
};

const mediaTop = (element: Element): number | null => {
	for (const media of element.querySelectorAll([...MEDIA].join(","))) {
		if (media.closest("[data-postkit-chrome]")) continue;
		const box = media.getBoundingClientRect();
		if (box.height > 0) return box.top;
	}
	return null;
};

export const visualTop = (element: Element) => {
	const line = firstTextLine(element)?.top ?? null;
	const painted =
		paintedTop(element, PAINT_DEPTH) ??
		(line === null ? null : mediaTop(element));
	const tops = [painted, line].filter((top): top is number => top !== null);
	return tops.length
		? Math.min(...tops)
		: element.getBoundingClientRect().top +
				px(getComputedStyle(element).paddingTop);
};

export const within = (box: Rect, x: number, y: number) =>
	x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
