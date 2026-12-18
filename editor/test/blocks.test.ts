import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, NodeSelection } from "prosemirror-state";
import { withAttribute } from "../src/mdx-doc/attributes";
import {
	deleteBlockAt,
	duplicateBlockAt,
	insertAfterBlock,
	moveBlock,
	topBlock,
} from "../src/chrome/blocks";
import {
	insertEmoji,
	setComponentAttribute,
} from "../src/chrome/component-commands";
import { linkInSelection, setLink } from "../src/commands";
import { callout, caretState, figureDoc, paragraph, run } from "./doc-fixture";

const names = (state: EditorState) =>
	state.doc.content.content.map(
		(node) => node.type.name + (node.textContent ? `:${node.textContent}` : ""),
	);

const stateAt = (pos: number) => caretState(figureDoc(), pos);

describe("block commands", () => {
	test("topBlock finds the top-level block for text and node selections", () => {
		expect(topBlock(stateAt(2))?.index).toBe(0);
		const base = figureDoc();
		const selected = EditorState.create({
			doc: base,
			selection: NodeSelection.create(base, 5),
		});
		expect(topBlock(selected)?.node.type.name).toBe("image");
	});

	test("blocks move, duplicate and delete while keeping a sensible selection", () => {
		const moved = run(stateAt(2), moveBlock(1));
		expect(names(moved)).toEqual(["image", "paragraph:one", "paragraph:three"]);
		expect(moved.selection.$from.parent.textContent).toBe("one");
		const back = run(moved, moveBlock(-1));
		expect(names(back)).toEqual(["paragraph:one", "image", "paragraph:three"]);
		expect(moveBlock(-1)(stateAt(2), () => undefined)).toBe(false);
		const duplicated = run(stateAt(2), duplicateBlockAt());
		expect(names(duplicated)).toEqual([
			"paragraph:one",
			"paragraph:one",
			"image",
			"paragraph:three",
		]);
		const removed = run(stateAt(2), deleteBlockAt());
		expect(names(removed)).toEqual(["image", "paragraph:three"]);
	});

	test("insertAfterBlock places a node after the current block and focuses inside it", () => {
		const next = run(stateAt(2), insertAfterBlock(callout(paragraph(""))));
		expect(names(next)).toEqual([
			"paragraph:one",
			"callout",
			"image",
			"paragraph:three",
		]);
		expect(next.selection.$from.node(1).type.name).toBe("callout");
	});

	test("component attributes are replaced, added and removed in place", () => {
		let state = EditorState.create({ doc: figureDoc() });
		state = run(
			state,
			setComponentAttribute(5, "alt", { kind: "string", value: "b" }),
		);
		state = run(
			state,
			setComponentAttribute(5, "background", { kind: "boolean" }),
		);
		expect(state.doc.child(1).attrs.attributes).toEqual([
			{ kind: "string", name: "alt", value: "b" },
			{ kind: "boolean", name: "background" },
		]);
		state = run(state, setComponentAttribute(5, "alt", null));
		expect(state.doc.child(1).attrs.attributes).toEqual([
			{ kind: "boolean", name: "background" },
		]);
	});

	test("withAttribute keeps attribute order when replacing", () => {
		const attributes = [
			{ kind: "expression", name: "src", value: "x" } as const,
			{ kind: "string", name: "alt", value: "a" } as const,
		];
		expect(
			withAttribute(attributes, "src", { kind: "expression", value: "y" })[0],
		).toEqual({ kind: "expression", name: "src", value: "y" });
	});

	test("emoji insertion yields an inline atom with the icon", () => {
		const next = run(stateAt(2), insertEmoji("smarty"));
		expect(next.doc.child(0).childCount).toBe(3);
		expect(next.doc.child(0).child(1).attrs.attributes).toEqual([
			{ kind: "string", name: "icon", value: "smarty" },
		]);
	});
});

describe("links", () => {
	test("a link is found from the start of the paragraph and set without toggling", () => {
		const whole = caretState(figureDoc(), 1, 4);
		const linked = run(whole, setLink("https://a.example"));
		expect(linkInSelection(linked)).toBe("https://a.example");
		const again = run(linked, setLink("https://b.example"));
		expect(linkInSelection(again)).toBe("https://b.example");
		expect(linkInSelection(run(again, setLink("")))).toBeUndefined();
	});
});
