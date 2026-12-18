import { afterEach, describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history } from "prosemirror-history";
import { setup } from "./field-draft-fixture";
import { figureDoc } from "./doc-fixture";

const { bindFieldKeys } = await import("../src/ui/inspector/fields/field-keys");

const mounted: (() => void)[] = [];
afterEach(() => {
	for (const unmount of mounted.splice(0)) unmount();
});

const mount = () => {
	const { draft } = setup();
	const view = new EditorView(
		document.body.appendChild(document.createElement("div")),
		{
			state: EditorState.create({ doc: figureDoc(), plugins: [history()] }),
		},
	);
	const field = document.body.appendChild(document.createElement("textarea"));
	const unbind = bindFieldKeys(field, draft, () => ({ enter: "newline" }));
	const end = view.state.doc.content.size;
	view.dispatch(view.state.tr.insertText("typed", end - 1));
	const typed = view.state.doc;
	mounted.push(() => {
		unbind();
		view.destroy();
		view.dom.remove();
		field.remove();
	});
	return { view, field, typed, unbind };
};

const historyInput = (target: EventTarget, inputType: string) => {
	const event = new InputEvent("beforeinput", {
		inputType,
		bubbles: true,
		cancelable: true,
	});
	target.dispatchEvent(event);
	return event;
};

describe("field keys: a focused field keeps history inputs from the document", () => {
	test.each(["historyUndo", "historyRedo"])(
		"%s aimed at the editor while the field has focus is blocked",
		(inputType) => {
			const { view, field, typed } = mount();
			field.focus();
			const event = historyInput(view.dom, inputType);
			expect(event.defaultPrevented).toBe(true);
			expect(view.state.doc.eq(typed)).toBe(true);
		},
	);

	test("historyUndo aimed at the focused field itself passes through", () => {
		const { field } = mount();
		field.focus();
		expect(historyInput(field, "historyUndo").defaultPrevented).toBe(false);
	});

	test("other input types aimed at the editor pass through", () => {
		const { view, field } = mount();
		field.focus();
		expect(historyInput(view.dom, "insertText").defaultPrevented).toBe(false);
	});

	test("without field focus the editor undoes its own edit", () => {
		const { view, typed } = mount();
		historyInput(view.dom, "historyUndo");
		expect(view.state.doc.eq(typed)).toBe(false);
	});

	test("after the field is unbound the editor undoes its own edit", () => {
		const { view, field, typed, unbind } = mount();
		field.focus();
		unbind();
		historyInput(view.dom, "historyUndo");
		expect(view.state.doc.eq(typed)).toBe(false);
	});
});
