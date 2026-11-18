import { expect, test } from "bun:test";
import "./dom";
import type { EditorView } from "prosemirror-view";

const { landingElement } = await import("../src/media/landing");

const fakeView = (dom: Node | null, size = 20) =>
	({
		state: { doc: { content: { size } } },
		nodeDOM: () => dom,
	}) as unknown as EditorView;

test("a landing whose element is still in the page uses it", () => {
	const element = document.body.appendChild(document.createElement("figure"));
	expect(landingElement({ view: fakeView(null), element, pos: 4 })).toBe(
		element,
	);
	element.remove();
});

test("a landing re-rendered since it landed resolves the current element", () => {
	const stale = document.createElement("figure");
	const current = document.body.appendChild(document.createElement("figure"));
	expect(
		landingElement({ view: fakeView(current), element: stale, pos: 4 }),
	).toBe(current);
	current.remove();
});

test("a landing past the end of the document has no element", () => {
	const stale = document.createElement("figure");
	expect(
		landingElement({ view: fakeView(stale, 2), element: stale, pos: 4 }),
	).toBeNull();
});
