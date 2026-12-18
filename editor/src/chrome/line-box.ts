import { contentBox, px, textRects } from "./geometry";

type Row = { top: number; bottom: number; height: number };

const INLINE = /^(inline|inline-block|inline-flex|inline-grid|contents)$/;

const flowsInline = (node: Node, root: Element) => {
	for (let at = node.parentElement; at && at !== root; at = at.parentElement)
		if (!INLINE.test(getComputedStyle(at).display)) return false;
	return true;
};

const firstBlockTop = (root: Element): number | null => {
	const walker = root.ownerDocument.createTreeWalker(
		root,
		NodeFilter.SHOW_ELEMENT,
	);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const element = node as Element;
		const style = getComputedStyle(element);
		if (INLINE.test(style.display) || style.display === "none") continue;
		if (style.position === "absolute" || style.position === "fixed") continue;
		const box = element.getBoundingClientRect();
		if (box.height > 0) return box.top - px(style.marginTop);
	}
	return null;
};

const rowsOf = (root: Element, limit: number): Row[] => {
	const rects = Array.from(
		textRects(root, (node) => flowsInline(node, root)),
	).filter((rect) => (rect.top + rect.bottom) / 2 < limit);
	rects.sort((a, b) => a.top - b.top);
	const rows: Row[] = [];
	for (const rect of rects) {
		const row = rows[rows.length - 1];
		if (row && (rect.top + rect.bottom) / 2 < row.bottom) {
			row.bottom = Math.max(row.bottom, rect.bottom);
			row.height = Math.max(row.height, rect.height);
		} else
			rows.push({ top: rect.top, bottom: rect.bottom, height: rect.height });
	}
	return rows;
};

export const firstLineBox = (element: Element) => {
	const { top, bottom: contentBottom } = contentBox(element);
	const leading = parseFloat(getComputedStyle(element).lineHeight);
	if (Number.isNaN(leading)) return { top, center: null };
	const blockTop = firstBlockTop(element);
	const bottom =
		blockTop !== null && blockTop > top
			? Math.min(blockTop, contentBottom)
			: contentBottom;
	const rows = rowsOf(element, bottom);
	if (!rows.length)
		return { top, center: top + Math.min(leading, bottom - top) / 2 };
	const rest = rows.slice(1);
	const regular = rest.every((row) => row.height <= leading);
	const end = regular
		? bottom - rest.length * leading
		: top + (bottom - top) / rows.length;
	return { top, center: (top + Math.max(end, top)) / 2 };
};
