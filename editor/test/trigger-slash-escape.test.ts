import { describe, expect, test } from "bun:test";
import { lineEditor } from "./trigger-fixture";

describe("slash trigger · Escape, undo and redo", () => {
	test("Escape suppresses it while typing on, ⌫ inside the query reopens it", () => {
		const editor = lineEditor("go ");
		editor.type("/he");
		editor.dismiss("slash");
		expect(editor.mode("slash")).toBe("dismissed");
		editor.type("a");
		expect(editor.slashOpen()).toBeNull();
		editor.backspace();
		expect(editor.slashOpen()).toBe(4);
		expect(editor.text()).toBe("go /he");
	});

	test("the caret leaving a dismissed run ends it; only typing reopens it", () => {
		const editor = lineEditor("go ");
		editor.type("/he");
		editor.dismiss("slash");
		editor.left(3);
		expect(editor.mode("slash")).toBe("closed");
		editor.right(3);
		expect(editor.slashOpen()).toBeNull();
		editor.type("a");
		expect(editor.slashOpen()).toBe(4);
	});

	test("undo across a dismissed '/' restores the text with no palette", () => {
		const editor = lineEditor("go ");
		editor.type("/tax");
		editor.dismiss("slash");
		editor.view.dispatch(editor.view.state.tr.setMeta("addToHistory", true));
		editor.undo();
		editor.redo();
		expect(editor.slashOpen()).toBeNull();
	});

	test("a fuzzy-only query keeps an open palette open but never opens a closed one", () => {
		const editor = lineEditor("go ");
		editor.type("/ab");
		expect(editor.slashOpen()).toBe(4);
		editor.type(" x");
		expect(editor.slashOpen()).toBeNull();
		editor.backspace();
		expect(editor.text()).toBe("go /ab ");
		expect(editor.slashOpen()).toBeNull();
	});

	test("clicking or arrowing onto an existing /usr or /api never opens it", () => {
		const editor = lineEditor("cd /api and /usr now");
		for (const pos of [5, 6, 7, 8, 13, 14, 15]) {
			editor.caretAt(pos);
			expect(editor.slashOpen()).toBeNull();
		}
	});

	test("a new '/' elsewhere opens even while an old run is suppressed", () => {
		const editor = lineEditor("go ");
		editor.type("/he");
		editor.dismiss("slash");
		editor.type(" /");
		expect(editor.slashOpen()).toBe(8);
	});

	test("undo of a typed '/' closes it and redo restores it closed", () => {
		const editor = lineEditor("go ");
		editor.type("/");
		expect(editor.slashOpen()).toBe(4);
		editor.undo();
		expect(editor.text()).toBe("go ");
		expect(editor.slashOpen()).toBeNull();
		editor.redo();
		expect(editor.text()).toBe("go /");
		expect(editor.slashOpen()).toBeNull();
	});

	test("redo of a typed query restores the run closed, typing reopens it", () => {
		const editor = lineEditor("go");
		editor.type(" /hea");
		expect(editor.slashOpen()).toBe(4);
		editor.undo();
		expect(editor.text()).toBe("go");
		expect(editor.mode("slash")).toBeNull();
		editor.redo();
		expect(editor.text()).toBe("go /hea");
		expect(editor.mode("slash")).toBe("closed");
		expect(editor.slashOpen()).toBeNull();
		editor.type("d");
		expect(editor.slashOpen()).toBe(4);
	});
});
