import { beforeAll, describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { schema } from "../src/mdx-doc/schema";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import {
	BLOCKS_TYPE,
	MDX_TYPE,
	copyBlocks,
	cutBlocks,
	loadMdx,
	pasteBlocks,
} from "../src/plugins/block-selection-clipboard";
import { mdxBlocks } from "../src/plugins/block-selection-mdx";

beforeAll(async () => {
	await loadMdx();
});
import { pointerSelection } from "../src/plugins/block-selection-pointer";
import { docOf, markdownOf, textPos } from "./doc-fixture";

const SOURCE = [
	"Alpha **bold**.",
	"1. one\n2. two\n3. three",
	'<Callout icon="smarty">\n\tInside.\n</Callout>',
	"Omega.",
].join("\n\n");

const viewWith = (first: string, last = first) => {
	const doc = docOf(SOURCE);
	const range = rangeBetween(doc, textPos(doc, first), textPos(doc, last))!;
	const state = EditorState.create({
		doc,
		selection: BlockSelection.create(doc, range),
	});
	return new EditorView(document.createElement("div"), { state });
};

const clipboard = (seed: Record<string, string> = {}) => {
	const data = new Map(Object.entries(seed));
	let prevented = false;
	const event = {
		clipboardData: {
			clearData: () => data.clear(),
			setData: (type: string, value: string) => data.set(type, value),
			getData: (type: string) => data.get(type) ?? "",
		},
		preventDefault: () => (prevented = true),
	} as unknown as ClipboardEvent;
	return { event, data, prevented: () => prevented };
};

describe("copying selected blocks", () => {
	test("writes MDX, plain text and HTML", () => {
		const view = viewWith("Alpha", "Inside");
		const { event, data, prevented } = clipboard();
		expect(copyBlocks(view, event)).toBe(true);
		expect(prevented()).toBe(true);
		expect(data.get(MDX_TYPE)).toBe(
			'Alpha **bold**.\n\n1. one\n2. two\n3. three\n\n<Callout icon="smarty">\n\tInside.\n</Callout>',
		);
		expect(data.get("text/plain")).toBe(
			"Alpha bold.\n\none\n\ntwo\n\nthree\n\nInside.",
		);
		expect(data.get("text/html")).toContain("<ol");
		expect(JSON.parse(data.get(BLOCKS_TYPE)!)).toHaveLength(3);
		view.destroy();
	});

	test("the lossless block format pastes back the same nodes", () => {
		const source = viewWith("Alpha", "Inside");
		const { event, data } = clipboard();
		copyBlocks(source, event);
		const target = viewWith("Omega");
		const paste = clipboard({ [BLOCKS_TYPE]: data.get(BLOCKS_TYPE)! });
		expect(pasteBlocks(target, paste.event)).toBe(true);
		const copied = markdownOf(source.state.doc).split("\n\nOmega.")[0];
		expect(markdownOf(target.state.doc)).toBe(`${copied}\n\n${copied}`);
		source.destroy();
		target.destroy();
	});

	test("selected list items copy as a list of their own kind", () => {
		const view = viewWith("two", "three");
		const { event, data } = clipboard();
		copyBlocks(view, event);
		expect(data.get(MDX_TYPE)).toBe("1. two\n2. three");
		view.destroy();
	});

	test("cut copies and removes in one step", () => {
		const view = viewWith("Alpha");
		const { event, data } = clipboard();
		expect(cutBlocks(view, event)).toBe(true);
		expect(data.get(MDX_TYPE)).toBe("Alpha **bold**.");
		expect(view.state.doc.firstChild?.type).toBe(schema.nodes.list);
		view.destroy();
	});
});

describe("pasting copied blocks", () => {
	test("MDX replaces the block selection with real components", () => {
		const view = viewWith("Omega");
		const { event } = clipboard({
			[MDX_TYPE]: '<Callout icon="jojo">\n\tPasted.\n</Callout>\n\nAfter.',
		});
		expect(pasteBlocks(view, event)).toBe(true);
		expect(
			markdownOf(view.state.doc).endsWith(
				'<Callout icon="jojo">\n  Pasted.\n</Callout>\n\nAfter.',
			),
		).toBe(true);
		view.destroy();
	});

	test("pastes without MDX are left to the default handler", () => {
		const view = viewWith("Omega");
		expect(pasteBlocks(view, clipboard({ "text/plain": "x" }).event)).toBe(
			false,
		);
		expect(mdxBlocks("")).toBeNull();
		view.destroy();
	});
});

describe("pointer selections", () => {
	test("keeps a block selection when the browser normalises the DOM range", () => {
		const view = viewWith("Alpha", "two");
		const { doc, selection } = view.state;
		const inner = pointerSelection(
			view,
			doc.resolve(selection.from + 1),
			doc.resolve(selection.to - 2),
		);
		expect(inner).toBe(selection);
		const partial = pointerSelection(
			view,
			doc.resolve(selection.from + 1),
			doc.resolve(selection.from + 5),
		);
		expect(partial).toBeNull();
		expect(
			pointerSelection(
				view,
				doc.resolve(selection.from + 1),
				doc.resolve(selection.from + 1),
			),
		).toBeNull();
		view.destroy();
	});
});
