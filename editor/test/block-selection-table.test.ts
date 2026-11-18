import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection, type Selection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, undo } from "prosemirror-history";
import type { Node as PmNode } from "prosemirror-model";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeAt, rangeBetween } from "../src/plugins/block-selection-range";
import { anchorRange, extendTo } from "../src/plugins/block-selection-motion";
import { moveBlocks } from "../src/chrome/block-selection-commands";
import { editorPlugins } from "../src/setup";
import { boundIn, entryById, registry } from "../src/commands/registry";
import { blockEntries } from "../src/commands/entries/blocks";
import { platform } from "../src/commands/platform";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { attempt, loaded, textPos } from "./doc-fixture";

const MOD = platform === "mac" ? { metaKey: true } : { ctrlKey: true };
const SOURCE = "Alpha.\n\nBeta.\n\nGamma.\n\n- one\n- two\n";
const CALLOUT = `Before.\n\n<Callout icon="smarty">\n\tInside one.\n\n\tInside two.\n</Callout>\n\nAfter.\n`;

const rangeState = (
	doc: PmNode,
	first: string,
	last = first,
	plugins = [history()],
) =>
	EditorState.create({
		doc,
		plugins,
		selection: BlockSelection.create(
			doc,
			rangeBetween(doc, textPos(doc, first), textPos(doc, last))!,
		),
	});

const texts = (selection: Selection) =>
	(selection as BlockSelection).blocks.map(({ node }) =>
		node.textContent.trim(),
	);

const press = (state: EditorState, init: KeyboardEventInit) => {
	const view = new EditorView(document.createElement("div"), { state });
	const event = new KeyboardEvent("keydown", { cancelable: true, ...init });
	const handled = Boolean(
		view.someProp("handleKeyDown", (f) => f(view, event)),
	);
	const next = view.state;
	view.destroy();
	return { handled, state: next };
};

const withPlugins = (state: EditorState) =>
	EditorState.create({
		doc: state.doc,
		selection: state.selection,
		plugins: editorPlugins(),
	});

describe("block selection table (01 §7.1)", () => {
	test("⇧-click on a handle with a caret in another block covers both and all between, at the shallowest depth", () => {
		const { doc } = loaded(SOURCE);
		const caret = TextSelection.create(doc, textPos(doc, "two") + 1);
		const target = rangeAt(doc, textPos(doc, "Alpha"))!;
		const next = extendTo(caret, anchorRange(caret)!, target)!;
		expect(next).toBeInstanceOf(BlockSelection);
		expect(texts(next)).toEqual(["Alpha.", "Beta.", "Gamma.", "onetwo"]);
		expect(next.$from.depth).toBe(0);
		expect((next as BlockSelection).headFirst).toBe(true);
	});

	test("a range across a callout's slot and a sibling paragraph lifts to the callout", () => {
		const { doc } = loaded(CALLOUT);
		const range = rangeBetween(
			doc,
			textPos(doc, "Inside two"),
			textPos(doc, "After"),
		)!;
		const blocks = BlockSelection.create(doc, range).blocks.map(
			({ node }) => node.type.name,
		);
		expect(blocks).toEqual(["callout", "paragraph"]);
	});

	for (const key of ["Backspace", "Delete"])
		test(`${key} on a range is one step and one undo, with exact bytes`, () => {
			const { doc, baseline } = loaded(SOURCE);
			const start = rangeState(doc, "Beta", "Gamma");
			const { handled, state } = press(withPlugins(start), { key });
			expect(handled).toBe(true);
			expect(serializeDoc(state.doc, baseline)).toBe(
				"Alpha.\n\n- one\n- two\n",
			);
			const back = attempt(state, undo).state;
			expect(serializeDoc(back.doc, baseline)).toBe(SOURCE);
			expect(attempt(back, undo).handled).toBe(false);
		});

	test("a range moves as a unit and is disabled at the edges", () => {
		const { doc } = loaded(SOURCE);
		const top = rangeState(doc, "Alpha", "Beta");
		expect(moveBlocks(-1)(top)).toBe(false);
		const moved = attempt(top, moveBlocks(1)).state;
		expect(texts(moved.selection)).toEqual(["Alpha.", "Beta."]);
		expect(moved.doc.firstChild?.textContent).toBe("Gamma.");
		const bottom = rangeState(doc, "Gamma", "two");
		expect(moveBlocks(1)(bottom)).toBe(false);
	});
});

describe("block selection table · ⇧⌘↑ / ⇧⌘↓ (q10)", () => {
	for (const key of ["ArrowUp", "ArrowDown"])
		test(`⇧⌘${key === "ArrowUp" ? "↑" : "↓"} with a caret keeps the browser's own select-to-edge`, () => {
			const { doc } = loaded(SOURCE);
			const state = EditorState.create({
				doc,
				selection: TextSelection.create(doc, textPos(doc, "Beta") + 2),
				plugins: editorPlugins(),
			});
			for (const mod of [{ metaKey: true }, { ctrlKey: true }]) {
				const result = press(state, { key, code: key, shiftKey: true, ...mod });
				expect(result.handled).toBe(false);
				expect(result.state.doc.eq(doc)).toBe(true);
			}
		});

	test("the move chords are not bound in text, code or cell", () => {
		for (const scope of ["text", "code", "cell"] as const)
			for (const keys of ["Shift-Mod-ArrowUp", "Shift-Mod-ArrowDown"])
				expect(boundIn(scope, keys, "mac")).toBe(false);
	});

	test("block.moveUp and block.moveDown are bound in the blocks scope only", () => {
		const entries = [...registry, ...blockEntries];
		for (const id of ["block.moveUp", "block.moveDown"])
			expect(entryById(id, entries)?.when).toEqual(["blocks"]);
		for (const keys of ["Shift-Mod-ArrowUp", "Shift-Mod-ArrowDown"]) {
			expect(boundIn("blocks", keys, "mac", entries)).toBe(true);
			for (const scope of ["text", "code", "cell"] as const)
				expect(boundIn(scope, keys, "mac", entries)).toBe(false);
		}
	});
});

describe("block selection table · keys by physical code", () => {
	test("⌘A on the Russian layout selects every block", () => {
		const { doc } = loaded(SOURCE);
		const { state } = press(withPlugins(rangeState(doc, "Beta")), {
			key: "ф",
			code: "KeyA",
			...MOD,
		});
		expect(texts(state.selection)).toEqual([
			"Alpha.",
			"Beta.",
			"Gamma.",
			"onetwo",
		]);
	});

	test("⌘D on the Russian layout duplicates the selection", () => {
		const { doc } = loaded(SOURCE);
		const { state } = press(withPlugins(rangeState(doc, "Beta")), {
			key: "в",
			code: "KeyD",
			...MOD,
		});
		const betas: string[] = [];
		state.doc.forEach((node) => {
			if (node.textContent === "Beta.") betas.push(node.textContent);
		});
		expect(betas).toHaveLength(2);
		expect(texts(state.selection)).toEqual(["Beta."]);
	});
});
