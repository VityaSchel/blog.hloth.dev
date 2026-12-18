import { describe, expect, test } from "bun:test";
import "./dom";
import { NodeSelection, type EditorState } from "prosemirror-state";
import { schema } from "../src/mdx-doc/schema";
import { caretState, paragraph, run } from "./doc-fixture";
import { guardKey, keyCommand, keyEvent, selectedCallout } from "./key-fixture";

const marked = (name: string, text: string) =>
	schema.nodes.paragraph.create(
		null,
		schema.text(text, [schema.marks.jsx.create({ name, attributes: [] })]),
	);
const press = (state: EditorState, keys: string[]) =>
	keys.reduce((current, key) => run(current, keyCommand(key)), state);

const range = ({ selection }: EditorState) => ({
	type: selection instanceof NodeSelection ? "node" : "text",
	from: selection.from,
	to: selection.to,
});

const pair = () =>
	schema.nodes.doc.create(null, [
		marked("Attachments", "test"),
		marked("Callout", "силли кет"),
		paragraph("after"),
	]);

describe("caret beside a component paragraph", () => {
	test("Delete at the end of a component paragraph selects the next one", () => {
		const after = press(caretState(pair(), 5), ["Delete"]);
		expect(after.doc.eq(pair())).toBe(true);
		expect(range(after)).toEqual({ type: "text", from: 7, to: 16 });
	});

	test("Backspace at the start of a component paragraph selects the previous one", () => {
		const after = press(caretState(pair(), 7), ["Backspace"]);
		expect(after.doc.eq(pair())).toBe(true);
		expect(range(after)).toEqual({ type: "text", from: 1, to: 5 });
	});

	test("a component paragraph selects a plain neighbour instead of joining it", () => {
		const after = press(caretState(pair(), 16), ["Delete"]);
		expect(after.doc.eq(pair())).toBe(true);
		expect(range(after)).toEqual({ type: "node", from: 17, to: 24 });
	});

	test("Enter then Backspace restores the document on both edges", () => {
		const end = press(caretState(pair(), 5), ["Enter", "Backspace"]);
		expect(end.doc.eq(pair())).toBe(true);
		expect(range(end)).toEqual({ type: "text", from: 5, to: 5 });
		const start = press(caretState(pair(), 7), ["Enter", "Backspace"]);
		expect(start.doc.eq(pair())).toBe(true);
		expect(range(start)).toEqual({ type: "text", from: 7, to: 7 });
	});

	test("plain paragraphs still join", () => {
		const doc = schema.nodes.doc.create(null, [
			paragraph("one"),
			paragraph("two"),
		]);
		const after = press(caretState(doc, 6), ["Backspace"]);
		expect(after.doc.childCount).toBe(1);
	});
});

describe("shortcuts on a whole component", () => {
	const mark = () => caretState(pair(), 1, 5);

	test("formatting shortcuts are swallowed", () => {
		for (const state of [mark(), selectedCallout()])
			for (const event of [
				keyEvent("x", { metaKey: true, shiftKey: true }),
				keyEvent("s", { metaKey: true, shiftKey: true }),
				keyEvent("b", { metaKey: true }),
				keyEvent("u", { metaKey: true }),
				keyEvent("и", { metaKey: true }),
			])
				expect(guardKey(state, event).handled).toBe(true);
	});

	test("clipboard and history pass", () => {
		for (const state of [mark(), selectedCallout()])
			for (const event of [
				keyEvent("c", { metaKey: true }),
				keyEvent("x", { metaKey: true }),
				keyEvent("z", { metaKey: true }),
				keyEvent("z", { metaKey: true, shiftKey: true }),
				keyEvent("ч", { metaKey: true, code: "KeyX" }),
			])
				expect(guardKey(state, event).handled).toBe(false);
	});

	test("modified Enter, Backspace and Delete leave the component alone", () => {
		for (const state of [mark(), selectedCallout()])
			for (const event of [
				keyEvent("Enter", { shiftKey: true }),
				keyEvent("Backspace", { metaKey: true }),
				keyEvent("Delete", { altKey: true }),
			]) {
				const { handled, state: after } = guardKey(state, event);
				expect({ handled, same: after.doc.eq(state.doc) }).toEqual({
					handled: true,
					same: true,
				});
			}
	});
});
