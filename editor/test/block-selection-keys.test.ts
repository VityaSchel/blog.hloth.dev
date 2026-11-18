import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { structuralKeys } from "../src/plugins/keys";
import { selectionGuard } from "../src/plugins/selection-guard";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import { platform } from "../src/commands/platform";
import { attempt, docOf, markdownOf, textPos } from "./doc-fixture";

const MOD = platform === "mac" ? { metaKey: true } : { ctrlKey: true };

const SOURCE = "Alpha.\n\nBeta.\n\nGamma.\n\n- one\n- two";

const caret = (text: string, offset = 1) => {
	const doc = docOf(SOURCE);
	const at = textPos(doc, text) + offset;
	return EditorState.create({ doc, selection: TextSelection.create(doc, at) });
};

const blocks = (first: string, last = first) => {
	const doc = docOf(SOURCE);
	const range = rangeBetween(doc, textPos(doc, first), textPos(doc, last))!;
	return EditorState.create({
		doc,
		selection: BlockSelection.create(doc, range),
	});
};

const press = (state: EditorState, key: string) =>
	attempt(state, structuralKeys[key]);

const guard = (
	state: EditorState,
	key: string,
	init: KeyboardEventInit = {},
) => {
	const view = new EditorView(document.createElement("div"), {
		state: state.reconfigure({ plugins: [selectionGuard()] }),
	});
	const event = new KeyboardEvent("keydown", {
		key,
		cancelable: true,
		...init,
	});
	const handled = view.someProp("handleKeyDown", (f) => f(view, event));
	const after = view.state;
	view.destroy();
	return { handled: Boolean(handled), state: after };
};

const texts = (state: EditorState) =>
	(state.selection as BlockSelection).blocks.map(
		({ node }) => node.textContent,
	);

describe("keys that start a block selection", () => {
	test("Escape selects the block holding the caret", () => {
		const { handled, state } = press(caret("Beta"), "Escape");
		expect(handled).toBe(true);
		expect(state.selection).toBeInstanceOf(BlockSelection);
		expect(texts(state)).toEqual(["Beta."]);
	});

	test("Mod-a selects the block text first and every block next", () => {
		const first = press(caret("Beta"), "Mod-a");
		expect(first.handled).toBe(true);
		expect(first.state.selection).toBeInstanceOf(TextSelection);
		expect(
			first.state.doc.textBetween(
				first.state.selection.from,
				first.state.selection.to,
			),
		).toBe("Beta.");
		const second = press(first.state, "Mod-a");
		expect(second.state.selection).toBeInstanceOf(BlockSelection);
		expect(second.state.selection.from).toBe(0);
	});
});

describe("keys inside a block selection", () => {
	test("Escape clears, arrows move and Shift+arrows extend", () => {
		expect(guard(blocks("Beta"), "Escape").state.selection.empty).toBe(true);
		expect(texts(guard(blocks("Beta"), "ArrowDown").state)).toEqual(["Gamma."]);
		expect(
			texts(guard(blocks("Beta"), "ArrowUp", { shiftKey: true }).state),
		).toEqual(["Alpha.", "Beta."]);
	});

	test("Backspace and Delete remove the selected blocks", () => {
		for (const key of ["Backspace", "Delete"]) {
			const { handled, state } = guard(blocks("Alpha", "Beta"), key);
			expect(handled).toBe(true);
			expect(markdownOf(state.doc)).toBe("Gamma.\n\n- one\n- two");
		}
	});

	test("typing on a range is swallowed while clipboard and history keys pass through", () => {
		const typed = guard(blocks("Alpha", "Beta"), "x");
		expect(typed.handled).toBe(true);
		expect(typed.state.doc.eq(blocks("Alpha", "Beta").doc)).toBe(true);
		const copy = { code: "KeyC", ...MOD };
		expect(guard(blocks("Beta"), "c", copy).handled).toBe(false);
		expect(guard(blocks("Beta"), "z", { code: "KeyZ", ...MOD }).handled).toBe(
			false,
		);
	});

	test("typing on one text block ends block mode and types at its end", () => {
		const typed = guard(blocks("Beta"), "x");
		expect(typed.handled).toBe(true);
		expect(markdownOf(typed.state.doc)).toBe(
			"Alpha.\n\nBeta.x\n\nGamma.\n\n- one\n- two",
		);
	});

	test("Tab indents selected list items and Mod-Alt-2 turns blocks into headings", () => {
		const tabbed = guard(blocks("two"), "Tab");
		expect(tabbed.handled).toBe(true);
		expect(markdownOf(tabbed.state.doc).endsWith("- one\n  - two")).toBe(true);
		const heading = guard(blocks("Alpha", "Beta"), "™", {
			...MOD,
			altKey: true,
			code: "Digit2",
		});
		expect(
			markdownOf(heading.state.doc).startsWith("## Alpha.\n\n## Beta."),
		).toBe(true);
	});
});
