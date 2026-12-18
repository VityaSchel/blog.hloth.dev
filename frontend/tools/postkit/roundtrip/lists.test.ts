import { describe, expect, test } from "bun:test";
import { visit } from "unist-util-visit";
import { EditorState, TextSelection, type Command } from "prosemirror-state";
import type { Node as PmNode } from "blog.hloth.dev-editor/src/mdx-doc";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
	type Baseline,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import { parseMdx } from "blog.hloth.dev-editor/src/mdx-doc/processor";
import { structuralKeys } from "blog.hloth.dev-editor/src/plugins/keys";
import { dropBlock } from "blog.hloth.dev-editor/src/chrome/drop-move";
import { readFileSync } from "node:fs";
import path from "node:path";

const post = {
	source: readFileSync(
		path.join(import.meta.dirname, "../e2e/fixtures/real-post/index.mdx"),
		"utf8",
	),
};

const caretIn = (doc: PmNode, text: string) => {
	let at = -1;
	doc.descendants((node, pos) => {
		if (at < 0 && node.isTextblock && node.textContent === text) at = pos + 1;
		return at < 0;
	});
	if (at < 0) throw new Error(`no "${text}" block`);
	return at;
};

const press = (source: string, text: string, command: Command) => {
	const baseline: Baseline = createBaseline(source);
	const doc = docFromBaseline(baseline);
	let state = EditorState.create({
		doc,
		selection: TextSelection.create(doc, caretIn(doc, text)),
	});
	expect(command(state, (tr) => (state = state.apply(tr)))).toBe(true);
	return { doc: state.doc, source: serializeDoc(state.doc, baseline) };
};

const spreads = (doc: PmNode) => {
	const found: boolean[] = [];
	doc.descendants((node) => {
		if (node.type.name === "list" || node.type.name === "listItem")
			found.push(Boolean(node.attrs.spread));
		return true;
	});
	return found;
};

const mdastSpreads = (source: string) => {
	const found: (boolean | null | undefined)[] = [];
	visit(parseMdx(source), (node) => {
		if (node.type === "list" || node.type === "listItem")
			found.push(node.spread);
	});
	return found;
};

const tab = structuralKeys.Tab;
const untab = structuralKeys["Shift-Tab"];

describe("nesting list items keeps lists tight", () => {
	test("Tab nests the real post's third item without a blank line and Shift-Tab restores it", () => {
		const nested = press(post.source, "Second item", tab);
		expect(nested.source).toContain(
			"1. ~~First item~~\n2. Third item\n   ```markdown\n   - List item\n   - Another item\n   - And another item\n   ```\n   - Second item\n\n#### Output",
		);
		expect(spreads(nested.doc).every((spread) => !spread)).toBe(true);
		expect(mdastSpreads(nested.source).every((spread) => !spread)).toBe(true);
		expect(press(nested.source, "Second item", untab).source).toBe(post.source);
	});

	test("Tab under the first item and Shift-Tab back are byte-identical", () => {
		const nested = press(post.source, "Third item", tab);
		expect(nested.source).toContain(
			"1. ~~First item~~\n   - Third item\n     ```markdown\n     - List item\n     - Another item\n     - And another item\n     ```\n2. Second item\n",
		);
		expect(press(nested.source, "Third item", untab).source).toBe(post.source);
	});

	test("nesting inside an already nested bullet list follows its two-space indent", () => {
		const nested = press(post.source, "Orange", tab);
		expect(nested.source).toContain("  - Apple\n    - Orange\n  - 1\n");
		expect(mdastSpreads(nested.source).every((spread) => !spread)).toBe(true);
		expect(press(nested.source, "Orange", untab).source).toBe(post.source);
	});

	test("un-nesting a deep item keeps the list tight", () => {
		const lifted = press(post.source, "4", untab);
		expect(lifted.source).toContain("    - 3\n    - 4\n  - Banana\n");
		expect(mdastSpreads(lifted.source).every((spread) => !spread)).toBe(true);
	});

	test("a loose list stays loose when an item is nested", () => {
		const source = "- a\n\n- b\n\n- c\n";
		const nested = press(source, "b", tab);
		expect(mdastSpreads(nested.source)[0]).toBe(true);
		expect(press(nested.source, "b", untab).source).toBe(source);
	});
});

const blockWith = (doc: PmNode, type: string, text: string) => {
	let at = -1;
	doc.descendants((node, pos) => {
		const own = type === "listItem" ? node.firstChild : node;
		if (at < 0 && node.type.name === type && own?.textContent.includes(text))
			at = pos;
		return at < 0;
	});
	if (at < 0) throw new Error(`no ${type} with "${text}"`);
	return at;
};

describe("code blocks move into the real post's nested list", () => {
	test("the Fruit fence dropped under Orange indents inside the item and comes back out", () => {
		const baseline = createBaseline(post.source);
		const doc = docFromBaseline(baseline);
		const state = EditorState.create({ doc });
		const code = blockWith(doc, "codeBlock", "- Fruit\n  - Apple");
		const orange = blockWith(doc, "listItem", "Orange");
		const placement = {
			kind: "sibling" as const,
			parent: orange,
			index: doc.nodeAt(orange)!.childCount,
		};
		const moved = dropBlock(state, code, placement)!;
		const source = serializeDoc(moved.doc, baseline);
		expect(source).toContain(
			"  - Orange\n    ```markdown\n    - Fruit\n      - Apple\n",
		);
		expect(source).toContain("      - Cheese\n    ```\n  - 1\n");
		expect(mdastSpreads(source).every((spread) => !spread)).toBe(true);
		const reparsed = docFromBaseline(createBaseline(source));
		const back = dropBlock(
			EditorState.create({ doc: reparsed }),
			blockWith(reparsed, "codeBlock", "- Fruit\n  - Apple"),
			{ kind: "sibling", parent: null, index: 0 },
		)!;
		expect(serializeDoc(back.doc, createBaseline(source))).toContain(
			"  - Apple\n  - Orange\n  - 1\n",
		);
	});
});
