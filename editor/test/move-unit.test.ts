import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { moveUnit } from "../src/chrome/move-unit";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import { docOf, textPos } from "./doc-fixture";

const blocksAt = (doc: PmNode, text: string) => {
	const at = textPos(doc, text);
	const range = rangeBetween(doc, at, at)!;
	return EditorState.create({
		doc,
		selection: BlockSelection.create(doc, range),
	});
};

const unitText = (state: EditorState) => {
	const unit = moveUnit(state);
	if (typeof unit !== "object") return unit;
	return state.doc.slice(unit.from, unit.to).content.firstChild!;
};

describe("moveUnit (chrome §4.5)", () => {
	test("a nested list item moves with its children, not the whole list", () => {
		const doc = docOf("- one\n  - two\n    - deep\n- three");
		const node = unitText(blocksAt(doc, "two")) as PmNode;
		expect(node.type.name).toBe("listItem");
		expect(node.textContent).toBe("twodeep");
	});

	test("a quote's paragraph moves inside the quote", () => {
		const doc = docOf("> first\n>\n> second\n\nAfter.");
		const node = unitText(blocksAt(doc, "second")) as PmNode;
		expect(node.type.name).toBe("paragraph");
		expect(node.textContent).toBe("second");
	});

	test("a code block selected in block mode moves as a whole", () => {
		const doc = docOf(
			"Before.\n\n```js\nlet a = 1;\nlet b = 2;\n```\n\nAfter.",
		);
		const node = unitText(blocksAt(doc, "let b")) as PmNode;
		expect(node.type.name).toBe("codeBlock");
	});

	test("any text selection keeps the native meaning", () => {
		const doc = docOf("Alpha.\n\n```js\nlet a = 1;\n```");
		for (const [from, to] of [
			[textPos(doc, "Alpha") + 1, textPos(doc, "Alpha") + 1],
			[textPos(doc, "Alpha"), textPos(doc, "Alpha") + 3],
			[textPos(doc, "let") + 2, textPos(doc, "let") + 2],
		])
			expect(
				moveUnit(
					EditorState.create({
						doc,
						selection: TextSelection.create(doc, from, to),
					}),
				),
			).toBe("native");
	});

	test("a footnote definition is not movable", () => {
		const doc = docOf("Quote[^1] here.\n\n[^1]: The talk.\n\nAfter.");
		let definition = -1;
		doc.descendants((node, pos) => {
			if (node.type.name === "footnoteDefinition") definition = pos;
			return definition < 0;
		});
		expect(definition).toBeGreaterThan(0);
		const state = EditorState.create({
			doc,
			selection: NodeSelection.create(doc, definition),
		});
		expect(moveUnit(state)).toBe("none");
	});
});
