import { describe, expect, test } from "bun:test";
import "./dom";
import {
	EditorState,
	NodeSelection,
	TextSelection,
	type Selection,
} from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { secondClickOn } from "../src/ui/inspector/second-click";
import { docOf, textPos } from "./doc-fixture";

const SOURCE =
	'Before.\n\n<Image src="x.avif" alt="A cat">\n\tCaption\n</Image>\n\nAfter.';

const imagePos = (view: EditorView) => {
	let found = -1;
	view.state.doc.forEach((node, offset) => {
		if (found < 0 && node.attrs.name === "Image") found = offset;
	});
	return found;
};

const mount = (select: (view: EditorView) => Selection) => {
	const doc = docOf(SOURCE);
	const view = new EditorView(document.createElement("div"), {
		state: EditorState.create({ doc }),
	});
	view.dispatch(view.state.tr.setSelection(select(view)));
	return view;
};

const onImage = () =>
	mount((view) => NodeSelection.create(view.state.doc, imagePos(view)));

const press = (target: Element, extra: Partial<PointerEvent> = {}) =>
	({
		button: 0,
		shiftKey: false,
		metaKey: false,
		ctrlKey: false,
		altKey: false,
		target,
		...extra,
	}) as PointerEvent;

const imageDom = (view: EditorView) =>
	view.nodeDOM(imagePos(view)) as HTMLElement;

describe("second click on the selected component (K11)", () => {
	test("a plain press inside the selected component asks for settings", () => {
		const view = onImage();
		expect(secondClickOn(view, press(imageDom(view)))?.from).toBe(
			imagePos(view),
		);
	});

	test.each(["shiftKey", "metaKey", "ctrlKey", "altKey"] as const)(
		"a press with %s extends or does something else",
		(modifier) => {
			const view = onImage();
			expect(
				secondClickOn(view, press(imageDom(view), { [modifier]: true })),
			).toBeNull();
		},
	);

	test("a secondary button does nothing", () => {
		const view = onImage();
		expect(
			secondClickOn(view, press(imageDom(view), { button: 2 })),
		).toBeNull();
	});

	test("the first click, with the caret in text, is not a second click", () => {
		const view = mount((v) =>
			TextSelection.create(v.state.doc, textPos(v.state.doc, "Before") + 1),
		);
		expect(secondClickOn(view, press(imageDom(view)))).toBeNull();
	});

	test("a press outside the selected component is not a second click", () => {
		const view = onImage();
		const outside = view.dom.querySelector("p")!;
		expect(secondClickOn(view, press(outside))).toBeNull();
	});

	test.each([
		["a nested component", "div", "postkit-component"],
		["a button", "button", ""],
		["an editable slot", "div", ""],
	])("a press on %s inside it is left to that control", (name, tag, cls) => {
		const view = onImage();
		const inner = document.createElement(tag);
		if (cls) inner.className = cls;
		if (name === "an editable slot")
			inner.setAttribute("data-postkit-slot", "");
		imageDom(view).append(inner);
		expect(secondClickOn(view, press(inner))).toBeNull();
	});
});
