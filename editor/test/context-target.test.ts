import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { contextTarget } from "../src/chrome/context-target";
import { BlockSelection } from "../src/plugins/block-selection";
import { doc, named, posOf, texted } from "./block-actions-fixture";

const paragraph = posOf(texted("paragraph", "A paragraph"));
const another = posOf(texted("paragraph", "Another"));
const callout = posOf(named("Callout"));
const inside = paragraph + 3;

const at = (selection: EditorState["selection"]) =>
	EditorState.create({ doc, selection });

const caret = at(TextSelection.create(doc, inside));
const hit = (
	grip: number | null,
	table = false,
	within: number | null = null,
) => ({
	grip,
	table,
	inside: within,
});

describe("right-click decides between the block menu and the native menu (chrome §5.3)", () => {
	test("text keeps the native menu", () => {
		expect(contextTarget(caret, hit(null, false, inside))).toEqual({
			kind: "native",
		});
	});

	test("a link inside text keeps the native menu", () => {
		expect(contextTarget(caret, hit(null, false, null))).toEqual({
			kind: "native",
		});
	});

	test("a grip opens the block menu for its block", () => {
		expect(contextTarget(caret, hit(another))).toEqual({
			kind: "menu",
			pos: another,
		});
	});

	test("a block-selected block opens the menu for the selection", () => {
		const state = at(
			BlockSelection.create(doc, {
				from: paragraph,
				to: another + doc.nodeAt(another)!.nodeSize,
			}),
		);
		expect(contextTarget(state, hit(null, false, another + 2))).toEqual({
			kind: "menu",
			pos: paragraph,
		});
	});

	test("a NodeSelected component opens its menu", () => {
		const state = at(NodeSelection.create(doc, callout));
		expect(contextTarget(state, hit(null, false, callout + 2))).toEqual({
			kind: "menu",
			pos: callout,
		});
	});

	test("a right-click outside the selected block keeps the native menu", () => {
		const state = at(NodeSelection.create(doc, callout));
		expect(contextTarget(state, hit(null, false, inside))).toEqual({
			kind: "native",
		});
	});

	test("a table grip opens its own menu", () => {
		expect(contextTarget(caret, hit(null, true))).toEqual({ kind: "table" });
	});
});
