import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorView } from "prosemirror-view";
import { titleState, titleString } from "../src/header/title";

const mount = (title: string) =>
	new EditorView(document.createElement("div"), {
		state: titleState(title, () => true),
	});

const press = (
	view: EditorView,
	key: string,
	modifiers: Partial<Record<"metaKey" | "ctrlKey" | "shiftKey", boolean>>,
) => {
	const event = new KeyboardEvent("keydown", {
		key,
		cancelable: true,
		...modifiers,
	});
	return Boolean(
		view.someProp("handleKeyDown", (handle) => handle(view, event)),
	);
};

const pressMod = (view: EditorView, key: string, shiftKey = false) =>
	press(view, key, { metaKey: true, shiftKey }) ||
	press(view, key, { ctrlKey: true, shiftKey });

const typeAtEnd = (view: EditorView, text: string) => {
	const end = view.state.doc.content.size;
	view.dispatch(view.state.tr.insertText(text, end));
};

describe("title history keys", () => {
	test("Mod-Y in the title does nothing: no redo, no edit, not handled", () => {
		const view = mount("Fixture post");
		typeAtEnd(view, "W");
		expect(pressMod(view, "z")).toBe(true);
		expect(titleString(view.state.doc)).toBe("Fixture post");
		for (const modifiers of [
			{ metaKey: true },
			{ ctrlKey: true },
			{ metaKey: true, shiftKey: true },
		]) {
			expect(press(view, "y", modifiers)).toBe(false);
			expect(press(view, "Y", modifiers)).toBe(false);
		}
		expect(titleString(view.state.doc)).toBe("Fixture post");
		expect(pressMod(view, "z", true)).toBe(true);
		expect(titleString(view.state.doc)).toBe("Fixture postW");
		view.destroy();
	});
});

describe("title placeholder", () => {
	test("an empty title carries the placeholder until the first character", () => {
		const view = mount("");
		expect(view.dom.getAttribute("data-placeholder")).toBe("Post title");
		typeAtEnd(view, "A");
		expect(view.dom.hasAttribute("data-placeholder")).toBe(false);
		view.dispatch(view.state.tr.delete(0, view.state.doc.content.size));
		expect(view.dom.getAttribute("data-placeholder")).toBe("Post title");
		view.destroy();
	});

	test("a filled title has no placeholder", () => {
		const view = mount("*Fixture* post");
		expect(view.dom.hasAttribute("data-placeholder")).toBe(false);
		view.destroy();
	});
});
