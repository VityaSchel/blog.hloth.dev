import { describe, expect, test } from "bun:test";
import { schema } from "../src/mdx-doc/schema";
import { lineEditor, paragraph, triggerEditor } from "./trigger-fixture";

describe("':' trigger · reopening", () => {
	test("erasing a missed query back to ':' reopens the picker", () => {
		const editor = lineEditor("so ");
		editor.type(":zzz");
		expect(editor.emoji()).toBeNull();
		expect(editor.mounts).toHaveLength(0);
		editor.backspace(2);
		expect(editor.emoji()).toMatchObject({ colon: 4, query: "z" });
		editor.backspace();
		expect(editor.emoji()).toMatchObject({ colon: 4, query: "" });
		expect(editor.mounts).toHaveLength(1);
	});

	test("a space closes it and erasing the space reopens it", () => {
		const editor = lineEditor("so ");
		editor.type(":co ");
		expect(editor.emoji()).toBeNull();
		editor.backspace();
		expect(editor.emoji()).toMatchObject({ query: "co", highlighted: "cool" });
	});

	test("the caret leaving and returning to the run closes and reopens it", () => {
		const editor = triggerEditor([paragraph("so "), paragraph("x")], 4);
		editor.type(":coo");
		editor.caretAt(11);
		expect(editor.emoji()).toBeNull();
		expect(editor.mounts).toHaveLength(0);
		editor.caretAt(6);
		expect(editor.emoji()).toMatchObject({ query: "c" });
		editor.left(2);
		expect(editor.emoji()).toBeNull();
	});

	test("undo of a typed ':' closes it and redo restores it closed", () => {
		const editor = lineEditor("so ");
		editor.type(":");
		editor.undo();
		expect(editor.emoji()).toBeNull();
		editor.redo();
		expect(editor.text()).toBe("so :");
		expect(editor.emoji()).toBeNull();
	});

	test("redo of a typed emoji query stays closed until typing goes on", () => {
		const editor = lineEditor("go");
		editor.type(" :smi");
		expect(editor.emoji()?.query).toBe("smi");
		editor.undo();
		expect(editor.mode("emoji")).toBeNull();
		editor.redo();
		expect(editor.text()).toBe("go :smi");
		expect(editor.mode("emoji")).toBe("closed");
		expect(editor.emoji()).toBeNull();
		editor.type("l");
		expect(editor.emoji()?.query).toBe("smil");
	});

	test("blur closes it, focus brings it back", () => {
		const editor = lineEditor("so ");
		editor.type(":co");
		editor.blur();
		expect(editor.emoji()).toBeNull();
		expect(editor.mounts).toHaveLength(0);
		editor.focus();
		expect(editor.emoji()).toMatchObject({ query: "co" });
	});
});

describe("':' trigger · guards", () => {
	test("12:30 never opens, even when erased back to '12:'", () => {
		const editor = lineEditor("at ");
		editor.type("12:30");
		expect(editor.mode("emoji")).toBeNull();
		editor.backspace(2);
		expect(editor.emoji()).toBeNull();
		editor.left();
		editor.right();
		expect(editor.emoji()).toBeNull();
	});

	test("a run whose leading space is deleted stops reopening", () => {
		const editor = lineEditor("so ");
		editor.type(":co");
		editor.caretAt(3);
		editor.view.dispatch(editor.view.state.tr.delete(3, 4));
		editor.caretAt(6);
		expect(editor.text()).toBe("so:co");
		expect(editor.emoji()).toBeNull();
	});

	test("Escape suppresses it until ':' is typed again", () => {
		const editor = lineEditor("so ");
		editor.type(":co");
		expect(editor.press("Escape")).toBe(true);
		expect(editor.mode("emoji")).toBe("dismissed");
		editor.backspace(2);
		expect(editor.emoji()).toBeNull();
		editor.backspace();
		editor.type(":");
		expect(editor.emoji()).toMatchObject({ query: "" });
	});

	test("keys during an IME composition are left to the IME", () => {
		const editor = lineEditor("so ");
		editor.type(":co");
		expect(editor.press("Enter", { isComposing: true })).toBe(false);
		expect(editor.press("Escape", { isComposing: true })).toBe(false);
		expect(editor.emoji()).toMatchObject({ query: "co" });
		editor.compose("o");
		expect(editor.emoji()).toMatchObject({ query: "coo" });
	});

	test("a committed IME ':' opens the picker like a committed '/'", async () => {
		const editor = lineEditor("so ");
		editor.compose(":");
		expect(editor.emoji()).toBeNull();
		await editor.endComposition();
		expect(editor.emoji()).toMatchObject({ colon: 4, query: "" });
		editor.compose("co");
		expect(editor.emoji()).toMatchObject({ query: "co" });
		const slash = lineEditor("go ");
		slash.compose("/");
		await slash.endComposition();
		expect(slash.slashOpen()).toBe(4);
	});

	test("a committed IME ':' after a word stays closed", async () => {
		const editor = lineEditor("a");
		editor.compose(":");
		await editor.endComposition();
		expect(editor.emoji()).toBeNull();
	});

	test("a pasted ':' does not open, a pasted space closes an open run", () => {
		const editor = lineEditor("so ");
		editor.paste(":");
		expect(editor.emoji()).toBeNull();
		editor.backspace();
		editor.type(":c");
		editor.paste(" x");
		expect(editor.emoji()).toBeNull();
	});

	test("picking replaces the run and forgets it", () => {
		const editor = lineEditor("so ");
		editor.type(":coo");
		expect(editor.press("Enter")).toBe(true);
		expect(editor.mode("emoji")).toBeNull();
		expect(editor.view.state.doc.firstChild!.lastChild?.type).toBe(
			schema.nodes.emoji,
		);
		editor.backspace();
		expect(editor.text()).toBe("so ");
		expect(editor.emoji()).toBeNull();
	});
});
