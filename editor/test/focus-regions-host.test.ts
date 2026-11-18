import { afterEach, describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, NodeSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { figureDoc } from "./doc-fixture";

const { FocusRegions, firstField, installFocusRegions } = await import(
	"../src/ui/regions/focus-regions"
);

const cleanups: (() => void)[] = [];
afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
	document.body.replaceChildren();
});

const panelHtml =
	'<button>Close</button><textarea id="alt"></textarea><input id="caption">';

const mount = () => {
	const view = new EditorView(
		document.body.appendChild(document.createElement("div")),
		{ state: EditorState.create({ doc: figureDoc() }) },
	);
	const panel = document.body.appendChild(document.createElement("div"));
	panel.setAttribute("role", "dialog");
	panel.setAttribute("data-focus-region", "inspector");
	panel.innerHTML = panelHtml;
	const remove = installFocusRegions(view, "mac");
	cleanups.push(() => {
		remove();
		view.destroy();
	});
	return { view, panel };
};

const key = (target: Element, init: KeyboardEventInit) => {
	const event = new KeyboardEvent("keydown", {
		bubbles: true,
		cancelable: true,
		...init,
	});
	target.dispatchEvent(event);
	return event;
};

const NEXT = { key: "j", code: "KeyJ", ctrlKey: true, metaKey: true };
const PREVIOUS = { ...NEXT, key: "J", shiftKey: true };

describe("entering a region restores its last-focused control", () => {
	test("the Inspector starts at its first field, not at Close", () => {
		const panel = document.body.appendChild(document.createElement("div"));
		panel.innerHTML = panelHtml;
		expect(firstField(panel)?.id).toBe("alt");
	});

	test("the field that last had focus is restored", () => {
		const { view, panel } = mount();
		const caption = panel.querySelector<HTMLElement>("#caption")!;
		caption.focus();
		view.focus();
		key(view.dom, NEXT);
		expect(document.activeElement).toBe(caption);
	});

	test("a removed control falls back to the first field", () => {
		const { view, panel } = mount();
		panel.querySelector<HTMLElement>("#caption")!.focus();
		panel.querySelector("#caption")!.remove();
		view.focus();
		key(view.dom, NEXT);
		expect(document.activeElement?.id).toBe("alt");
	});

	test("the document gets its selection back", () => {
		const { view, panel } = mount();
		view.dispatch(
			view.state.tr.setSelection(NodeSelection.create(view.state.doc, 0)),
		);
		view.focus();
		key(view.dom, NEXT);
		expect(panel.contains(document.activeElement)).toBe(true);
		const event = key(document.activeElement!, NEXT);
		expect(event.defaultPrevented).toBe(true);
		expect(view.dom.contains(document.activeElement)).toBe(true);
		expect(view.state.selection).toBeInstanceOf(NodeSelection);
		expect(view.state.selection.from).toBe(0);
	});
});

describe("the host listener", () => {
	test("⌃⌘J and ⇧⌃⌘J move between the document and the Inspector", () => {
		const { view, panel } = mount();
		view.focus();
		expect(key(view.dom, NEXT).defaultPrevented).toBe(true);
		expect(document.activeElement?.id).toBe("alt");
		key(document.activeElement!, PREVIOUS);
		expect(view.dom.contains(document.activeElement)).toBe(true);
		key(view.dom, PREVIOUS);
		expect(panel.contains(document.activeElement)).toBe(true);
	});

	test("the Russian layout and F6 move too", () => {
		const { view } = mount();
		view.focus();
		key(view.dom, { ...NEXT, key: "о" });
		expect(document.activeElement?.id).toBe("alt");
		const f6 = key(document.activeElement!, { key: "F6", code: "F6" });
		expect(f6.defaultPrevented).toBe(true);
		expect(view.dom.contains(document.activeElement)).toBe(true);
	});

	test("ordinary keys never move focus and are not prevented", () => {
		const { view } = mount();
		view.focus();
		for (const init of [
			{ key: "j", code: "KeyJ" },
			{ key: "j", code: "KeyJ", metaKey: true },
			{ key: "Tab", code: "Tab" },
			{ key: "F7", code: "F7" },
		])
			expect(key(view.dom, init).defaultPrevented).toBe(false);
		expect(view.dom.contains(document.activeElement)).toBe(true);
	});

	test("inside a modal dialog or an open menu the chord moves nothing", () => {
		const { view } = mount();
		for (const attribute of [
			["aria-modal", "true"],
			["role", "menu"],
		]) {
			const modal = document.body.appendChild(document.createElement("div"));
			modal.setAttribute(attribute[0], attribute[1]);
			modal.innerHTML = "<input>";
			const input = modal.querySelector("input")!;
			input.focus();
			expect(key(input, NEXT).defaultPrevented).toBe(true);
			expect(document.activeElement).toBe(input);
			modal.remove();
		}
		view.focus();
	});

	test("an Inspector with no fields is skipped", () => {
		const { view, panel } = mount();
		panel.innerHTML = "<p>No settings for this block.</p>";
		view.focus();
		key(view.dom, NEXT);
		expect(view.dom.contains(document.activeElement)).toBe(true);
		expect(
			new FocusRegions([{ id: "inspector", roots: () => [panel] }]).present(),
		).toEqual([]);
	});
});
