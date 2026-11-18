import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { revealBlock } from "../src/chrome/caret-anchor";
import { docOf } from "./doc-fixture";

const VIEWPORT = 900;

const reveal = (top: number, height: number) => {
	const view = new EditorView(document.createElement("div"), {
		state: EditorState.create({ doc: docOf("Alpha.\n\nBeta.") }),
	});
	const dom = view.nodeDOM(0) as HTMLElement;
	const scrolled: number[] = [];
	const scrollBy = window.scrollBy;
	dom.getBoundingClientRect = () =>
		({ top, height, bottom: top + height }) as DOMRect;
	window.scrollBy = ((options: ScrollToOptions) =>
		void scrolled.push(options.top ?? 0)) as typeof window.scrollBy;
	window.innerHeight = VIEWPORT;
	revealBlock(view, 0);
	window.scrollBy = scrollBy;
	view.destroy();
	return scrolled;
};

describe("revealBlock before a hotkey open", () => {
	test("a block above the fold comes down to 8 px from the top", () => {
		expect(reveal(-100, 192)).toEqual([-108]);
		expect(reveal(3, 192)).toEqual([-5]);
	});

	test("a block below the fold comes up to 8 px from the bottom", () => {
		expect(reveal(800, 192)).toEqual([100]);
	});

	test("a block taller than the viewport brings its first line in", () => {
		expect(reveal(-400, 1400)).toEqual([-408]);
		expect(reveal(950, 1400)).toEqual([942]);
	});

	test("a block on screen, or a tall block whose first line is, stays put", () => {
		expect(reveal(20, 192)).toEqual([]);
		expect(reveal(20, 1400)).toEqual([]);
	});

	test("a position with no DOM node does nothing", () => {
		const view = new EditorView(document.createElement("div"), {
			state: EditorState.create({ doc: docOf("Alpha.") }),
		});
		expect(() => revealBlock(view, 99)).not.toThrow();
		view.destroy();
	});
});
