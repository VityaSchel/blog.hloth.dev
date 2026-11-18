import { afterEach, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history } from "prosemirror-history";
import { schema } from "../src/mdx-doc/schema";

const { strayUndo } = await import("../src/stray-undo");
const { platform } = await import("../src/commands/platform");
const MOD = platform === "mac" ? { metaKey: true } : { ctrlKey: true };

const views: EditorView[] = [];
afterEach(() => {
	for (const view of views.splice(0)) view.destroy();
	document.body.replaceChildren();
});

const mount = () => {
	const doc = schema.nodes.doc.create(
		null,
		schema.nodes.paragraph.create(null, schema.text("one")),
	);
	const view = new EditorView(
		document.body.appendChild(document.createElement("div")),
		{
			state: EditorState.create({ doc, plugins: [history()] }),
		},
	);
	views.push(view);
	view.dispatch(
		view.state.tr
			.setSelection(TextSelection.create(view.state.doc, 4))
			.insertText("!"),
	);
	return view;
};

const undoKey = (target: EventTarget) => {
	const event = new KeyboardEvent("keydown", {
		key: "z",
		code: "KeyZ",
		...MOD,
		bubbles: true,
		cancelable: true,
	});
	Object.defineProperty(event, "target", { value: target });
	return event;
};

test("⌘Z with nothing focused undoes the document", () => {
	const view = mount();
	const event = undoKey(document.body);
	expect(strayUndo(view, event)).toBe(true);
	expect(event.defaultPrevented).toBe(true);
	expect(view.state.doc.textContent).toBe("one");
});

test("⌘Z in a focused control is left to that control", () => {
	const view = mount();
	const input = document.body.appendChild(document.createElement("input"));
	expect(strayUndo(view, undoKey(input))).toBe(false);
	expect(view.state.doc.textContent).toBe("one!");
});
