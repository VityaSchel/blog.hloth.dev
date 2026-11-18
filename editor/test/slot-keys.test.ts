import { describe, expect, test } from "bun:test";
import { NodeSelection, type EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { caretState, paragraph, run } from "./doc-fixture";
import { keyCommand } from "./key-fixture";

const callout = (...texts: string[]) =>
	schema.nodes.callout.createChecked(
		{ name: "Callout", attributes: [], oneLine: 0 },
		texts.map(paragraph),
	);
const doc = (...blocks: PmNode[]) => schema.nodes.doc.create(null, blocks);

const press = (state: EditorState, key: string) => run(state, keyCommand(key));

const selected = ({ selection }: EditorState) =>
	selection instanceof NodeSelection
		? `${selection.node.type.name}@${selection.from}`
		: `caret@${selection.from}`;

describe("keys at the edges of a component slot", () => {
	const two = doc(callout("test"), callout("silly"));
	const secondStart = two.child(0).nodeSize;

	test("Delete at the end of the slot selects the next component", () => {
		expect(selected(press(caretState(two, 6), "Delete"))).toBe(
			`callout@${secondStart}`,
		);
		expect(press(caretState(two, 6), "Delete").doc.eq(two)).toBe(true);
	});

	test("Backspace at the start of the slot selects its own component", () => {
		const state = press(caretState(two, secondStart + 2), "Backspace");
		expect(selected(state)).toBe(`callout@${secondStart}`);
		expect(state.doc.eq(two)).toBe(true);
	});

	test("Enter at the end of the slot adds a paragraph inside it", () => {
		const state = press(caretState(two, 6), "Enter");
		expect(state.doc.child(0).childCount).toBe(2);
		expect(state.selection.$from.node(1).type.name).toBe("callout");
	});

	test("Backspace on a blank line after a component removes it and selects the component", () => {
		const withBlank = doc(callout("test"), paragraph(""), paragraph("after"));
		const state = press(
			caretState(withBlank, withBlank.child(0).nodeSize + 1),
			"Backspace",
		);
		expect(selected(state)).toBe("callout@0");
		expect(state.doc.childCount).toBe(2);
	});
});
