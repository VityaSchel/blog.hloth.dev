import type { Page } from "@playwright/test";

type ProbeDom = {
	textLine: (element: Element, locked?: boolean) => DOMRect | null;
	lineBoxCenter: (element: Element) => number;
	paintedTop: (element: Element) => number;
	lockedPiece: (element: Element) => Element | undefined;
};

declare global {
	interface Window {
		__probeDom?: ProbeDom;
	}
}

const install = () => {
	const view = window.__postkit!.view;
	const textLine = (element: Element, locked = false) => {
		const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
		const range = document.createRange();
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (!/\S/.test((node as Text).data)) continue;
			if (node.parentElement?.closest("[data-postkit-chrome]")) continue;
			const chrome = node.parentElement?.closest('[contenteditable="false"]');
			if (chrome && !locked) continue;
			range.selectNodeContents(node);
			const line = Array.from(range.getClientRects()).find((b) => b.height > 0);
			if (line) return line;
		}
		return null;
	};
	const observer = (
		view as unknown as { domObserver: { stop(): void; start(): void } }
	).domObserver;
	const lineBoxCenter = (element: Element) => {
		const marker = (align: string) => {
			const span = document.createElement("span");
			span.style.cssText = `display:inline-block;width:0;height:0;vertical-align:${align}`;
			return span;
		};
		const top = marker("top");
		const bottom = marker("bottom");
		observer.stop();
		element.prepend(top, bottom);
		const center =
			(top.getBoundingClientRect().top +
				bottom.getBoundingClientRect().bottom) /
			2;
		top.remove();
		bottom.remove();
		observer.start();
		return center;
	};
	const painted = (element: Element) => {
		const style = getComputedStyle(element);
		return (
			/^(IMG|IFRAME|VIDEO|PICTURE|CANVAS|TABLE)$/.test(element.tagName) ||
			parseFloat(style.borderTopWidth) > 0 ||
			!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(style.backgroundColor)
		);
	};
	const paintedTop = (element: Element) => {
		const tops = [element, ...Array.from(element.querySelectorAll("*"))]
			.filter(
				(n) =>
					!n.closest("[data-postkit-chrome]") &&
					painted(n) &&
					n.getBoundingClientRect().height > 0,
			)
			.map((n) => n.getBoundingClientRect().top);
		const text = textLine(element, true);
		if (text) tops.push(text.top);
		return tops.length
			? Math.min(...tops)
			: element.getBoundingClientRect().top;
	};
	const lockedPiece = (element: Element) =>
		Array.from(element.querySelectorAll('[contenteditable="false"]')).find(
			(node) => {
				const box = node.getBoundingClientRect();
				return node.tagName !== "IFRAME" && box.width > 8 && box.height > 8;
			},
		);
	window.__probeDom = { textLine, lineBoxCenter, paintedTop, lockedPiece };
};

export const installProbeDom = (page: Page) => page.evaluate(install);
