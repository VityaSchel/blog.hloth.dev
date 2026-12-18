import { describe, expect, test } from "bun:test";
import "./dom";
import type { EditorView } from "prosemirror-view";
import { seamRoot } from "../src/nodeviews/seam-click";

type Box = { left: number; top: number; right: number; bottom: number };

const place = (element: Element, box: Box) => {
	element.getBoundingClientRect = () =>
		({
			...box,
			x: box.left,
			y: box.top,
			width: box.right - box.left,
			height: box.bottom - box.top,
		}) as DOMRect;
};

const page = () => {
	const dom = document.createElement("div");
	dom.innerHTML = `<div class="postkit-component" data-component="Callout"><div data-postkit-slot><p>Thrtant</p><span class="postkit-component-inline" data-component="Callout"><div><span data-postkit-inline-slot>CHANGE</span></div></span></div></div>`;
	const outer = dom.querySelector(".postkit-component")!;
	const slot = dom.querySelector("[data-postkit-slot]")!;
	const inline = dom.querySelector(".postkit-component-inline")!;
	place(outer, { left: 330, top: 365.4, right: 980, bottom: 533.4 });
	place(slot, { left: 360, top: 377.4, right: 970, bottom: 521.4 });
	place(inline, { left: 346, top: 422.4, right: 966, bottom: 478.4 });
	place(dom.querySelector("[data-postkit-inline-slot]")!, {
		left: 392,
		top: 441.4,
		right: 500,
		bottom: 461.4,
	});
	return { view: { dom } as unknown as EditorView, dom, slot, inline, outer };
};

const press = (target: Element, clientX: number, clientY: number, button = 0) =>
	({ target, clientX, clientY, button }) as unknown as MouseEvent;

describe("seamRoot: Firefox rounds the pointer to whole pixels", () => {
	test("a press on the slot 0.4 px inside a nested component's bottom edge picks that component", () => {
		const { view, slot, inline } = page();
		expect(seamRoot(view, press(slot, 410, 478))).toBe(inline);
	});

	test("a press on the slot up to 1 px outside a nested component still picks it", () => {
		const { view, slot, inline } = page();
		expect(seamRoot(view, press(slot, 410, 479.3))).toBe(inline);
		expect(seamRoot(view, press(slot, 966.8, 450))).toBe(inline);
	});

	test("a press 2 px below the nested component is left to the browser", () => {
		const { view, slot } = page();
		expect(seamRoot(view, press(slot, 410, 480.5))).toBeNull();
	});

	test("a press inside the nested component's own slot is left to the browser", () => {
		const { view, slot } = page();
		expect(seamRoot(view, press(slot, 400, 450))).toBeNull();
	});

	test("on the editor root, only the 1 px seam outside a box counts", () => {
		const { view, dom, outer } = page();
		expect(seamRoot(view, press(dom, 500, 364.6))).toBe(outer);
		expect(seamRoot(view, press(dom, 500, 534))).toBe(outer);
		expect(seamRoot(view, press(dom, 500, 400))).toBeNull();
		expect(seamRoot(view, press(dom, 500, 362))).toBeNull();
	});

	test("text targets and other buttons are ignored", () => {
		const { view, dom, slot } = page();
		expect(seamRoot(view, press(dom.querySelector("p")!, 410, 478))).toBeNull();
		expect(seamRoot(view, press(slot, 410, 478, 2))).toBeNull();
	});
});
