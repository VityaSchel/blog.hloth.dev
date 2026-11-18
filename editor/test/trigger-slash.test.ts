import { describe, expect, test } from "bun:test";
import { schema } from "../src/mdx-doc/schema";
import { lineEditor, paragraph, triggerEditor } from "./trigger-fixture";

describe("slash trigger · opening", () => {
	test("typing '/' where it is allowed opens the palette", () => {
		const editor = lineEditor("go ");
		editor.type("/");
		expect(editor.mode("slash")).toBe("open");
		expect(editor.slashOpen()).toBe(4);
	});

	test("typing '/' inside a word, a heading or inline code stays closed", () => {
		const word = lineEditor("and");
		word.type("/");
		expect(word.slashOpen()).toBeNull();
		const heading = triggerEditor([schema.nodes.heading.create({ depth: 2 })]);
		heading.type("/");
		expect(heading.slashOpen()).toBeNull();
		const code = lineEditor();
		code.view.dispatch(
			code.view.state.tr
				.insertText("x ")
				.addMark(1, 3, schema.marks.code.create()),
		);
		code.type("/");
		expect(code.mode("slash")).toBeNull();
		expect(code.slashOpen()).toBeNull();
	});

	test("pasting '/' never opens the palette", () => {
		const editor = lineEditor("go ");
		editor.paste("/");
		expect(editor.slashOpen()).toBeNull();
		expect(editor.mode("slash")).toBeNull();
	});

	test("an IME composition that produces '/' opens it once committed", () => {
		const editor = lineEditor("go ");
		editor.compose("/");
		expect(editor.slashOpen()).toBeNull();
		editor.commit("/");
		expect(editor.slashOpen()).toBe(4);
	});

	test("unrelated edits elsewhere leave a bare '/' at the caret closed", () => {
		const editor = triggerEditor([paragraph("a /"), paragraph("b")], 4);
		editor.view.dispatch(editor.view.state.tr.insertText("c", 7));
		expect(editor.slashOpen()).toBeNull();
	});
});

describe("slash trigger · editing the query", () => {
	test("erasing a missed query back to '/' reopens the palette", () => {
		const editor = lineEditor("go ");
		editor.type("/zzz");
		expect(editor.slashOpen()).toBeNull();
		expect(editor.mode("slash")).toBe("closed");
		editor.backspace(2);
		expect(editor.slashOpen()).toBe(4);
		editor.backspace();
		expect(editor.slashOpen()).toBe(4);
		expect(editor.text()).toBe("go /");
	});

	test("a matching query with spaces stays open, a leading space closes", () => {
		const editor = lineEditor();
		editor.type("/heading 1");
		expect(editor.slashOpen()).toBe(1);
		editor.backspace(9);
		editor.type(" ");
		expect(editor.slashOpen()).toBeNull();
		editor.backspace();
		expect(editor.slashOpen()).toBe(1);
	});

	test("deleting the '/' closes it and forgets the run", () => {
		const editor = lineEditor("go ");
		editor.type("/he");
		editor.backspace(3);
		expect(editor.mode("slash")).toBeNull();
		editor.type("he");
		expect(editor.slashOpen()).toBeNull();
	});

	test("a pasted query inside an open run filters like typing", () => {
		const editor = lineEditor("go ");
		editor.type("/");
		editor.paste("call");
		expect(editor.slashOpen()).toBe(4);
		editor.paste("zz yy");
		expect(editor.slashOpen()).toBeNull();
	});
});

describe("slash trigger · misses", () => {
	test("stays open for two characters without matches, closes on the third", () => {
		const editor = lineEditor("a ");
		const open: boolean[] = [];
		for (const character of "/tzzz") {
			editor.type(character);
			open.push(editor.slashOpen() !== null);
		}
		expect(open).toEqual([true, true, true, true, false]);
	});

	test("a missed query closes on a space and a leading space never opens", () => {
		const missed = lineEditor("a ");
		missed.type("/zb");
		expect(missed.slashOpen()).toBe(3);
		missed.type(" ");
		expect(missed.slashOpen()).toBeNull();
		const leading = lineEditor("a ");
		leading.type("/ ");
		expect(leading.slashOpen()).toBeNull();
	});
});

describe("slash trigger · caret and focus", () => {
	test("the caret leaving the run closes it and returning reopens it", () => {
		const editor = triggerEditor([paragraph("go "), paragraph("next")], 4);
		editor.type("/hea");
		editor.left(4);
		expect(editor.slashOpen()).toBeNull();
		editor.right(2);
		expect(editor.slashOpen()).toBe(4);
		editor.caretAt(12);
		expect(editor.slashOpen()).toBeNull();
		editor.caretAt(8);
		expect(editor.slashOpen()).toBe(4);
	});

	test("arrowing back into a run that closed on misses keeps it closed", () => {
		const editor = lineEditor("ls ");
		editor.type("/usr/bin");
		expect(editor.slashOpen()).toBeNull();
		editor.left(6);
		expect(editor.slashOpen()).toBeNull();
		editor.right(1);
		expect(editor.slashOpen()).toBeNull();
		editor.backspace();
		expect(editor.slashOpen()).toBe(4);
	});

	test("a run closed by a space stays closed when the caret steps back in", () => {
		const editor = lineEditor("go ");
		editor.type("/zb ");
		editor.left(1);
		expect(editor.slashOpen()).toBeNull();
		editor.right(1);
		editor.backspace();
		expect(editor.slashOpen()).toBe(4);
	});

	test("a range selection closes it, collapsing back reopens it", () => {
		const editor = lineEditor("go ");
		editor.type("/he");
		editor.select(5, 7);
		expect(editor.slashOpen()).toBeNull();
		editor.caretAt(7);
		expect(editor.slashOpen()).toBe(4);
	});

	test("blur closes it and focus with the caret in the run reopens it", () => {
		const editor = lineEditor("go ");
		editor.type("/he");
		editor.blur();
		expect(editor.slashOpen()).toBeNull();
		editor.backspace();
		expect(editor.slashOpen()).toBeNull();
		editor.focus();
		expect(editor.slashOpen()).toBe(4);
	});

	test("an outside close keeps it closed until the caret moves or text changes", () => {
		const editor = lineEditor("go ");
		editor.type("/he");
		editor.closeChrome();
		expect(editor.mode("slash")).toBe("closed");
		expect(editor.slashOpen()).toBeNull();
		editor.view.dispatch(editor.view.state.tr.setMeta("unrelated", true));
		expect(editor.slashOpen()).toBeNull();
		editor.type("a");
		expect(editor.slashOpen()).toBe(4);
	});
});
