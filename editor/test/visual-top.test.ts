import "./dom";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { visualTop } from "../src/chrome/geometry";

const rect = (top: number, height: number) => new DOMRect(0, top, 100, height);

const boxOf = (element: Element | null) => {
	const at = element?.closest("[data-top]");
	return rect(Number(at?.getAttribute("data-top") ?? 0), 20);
};

const PLAIN = {
	borderTopWidth: "0px",
	backgroundColor: "transparent",
	paddingTop: "0px",
} as CSSStyleDeclaration;

const real = {
	style: globalThis.getComputedStyle,
	box: Element.prototype.getBoundingClientRect,
	rects: Range.prototype.getClientRects,
};

beforeEach(() => {
	globalThis.getComputedStyle = () => PLAIN;
	Element.prototype.getBoundingClientRect = function () {
		return boxOf(this);
	};
	Range.prototype.getClientRects = function () {
		const node = this.startContainer;
		return [boxOf(node.parentElement)] as unknown as DOMRectList;
	};
});
afterEach(() => {
	globalThis.getComputedStyle = real.style;
	Element.prototype.getBoundingClientRect = real.box;
	Range.prototype.getClientRects = real.rects;
});

const block = (html: string) => {
	const root = document.createElement("div");
	root.dataset.top = "0";
	root.innerHTML = html;
	document.body.append(root);
	return root;
};

const nested = (html: string, depth: number): string =>
	depth === 0 ? html : `<div>${nested(html, depth - 1)}</div>`;

describe("where a block's grip sits", () => {
	test("a captioned gallery's grip is at its pictures, however deep", () => {
		const grid = nested('<img data-top="16" src="a.avif">', 6);
		const gallery = block(`${grid}<p data-top="700">Caption</p>`);
		expect(visualTop(gallery)).toBe(16);
	});

	test("text above the pictures keeps the grip at the text", () => {
		const grid = nested('<img data-top="90" src="a.avif">', 6);
		const component = block(`<p data-top="40">Heading</p>${grid}`);
		expect(visualTop(component)).toBe(40);
	});

	test("a picture Postkit draws itself does not move the grip", () => {
		const drawn = nested('<img data-top="4" src="a.avif">', 6);
		const component = block(
			`<div data-postkit-chrome>${drawn}</div><p data-top="40">Text</p>`,
		);
		expect(visualTop(component)).toBe(40);
	});
});
