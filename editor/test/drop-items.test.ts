import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { dropPlacements, planDrop } from "../src/chrome/drop-rules";
import { parseMdx } from "../src/mdx-doc/processor";
import { byName, byText, find } from "./doc-fixture";
import { drop, load } from "./drop-fixture";

const NESTED = "- a\n  - b\n  - c\n\n```js\nx\n```\n\nAfter.\n";

const itemOf = (text: string) => (doc: PmNode) =>
	find(doc, byText("listItem", text));

const intoItem = (text: string) => (doc: PmNode) => {
	const item = itemOf(text)(doc);
	return {
		kind: "sibling" as const,
		parent: item,
		index: doc.nodeAt(item)!.childCount,
	};
};

type Tree = { type: string; spread?: boolean | null; children?: Tree[] };

const flow = (source: string) => {
	const found: string[] = [];
	const visit = (node: Tree, depth: number) => {
		if (node.type !== "root") found.push(`${depth}:${node.type}`);
		for (const child of node.children ?? []) visit(child, depth + 1);
	};
	visit(parseMdx(source) as unknown as Tree, 0);
	return found;
};

describe("list items take code blocks, quotes and components", () => {
	test("a code block dropped into a nested item stays tight and indented", () => {
		const file = drop(
			NESTED,
			(doc) => find(doc, byName("codeBlock")),
			intoItem("b"),
		);
		expect(file).toBe(
			"- a\n  - b\n    ```js\n    x\n    ```\n  - c\n\nAfter.\n",
		);
		expect(flow(file!)).toContain("5:code");
	});

	test("a quote dropped into an item keeps the list tight", () => {
		const file = drop(
			"- a\n- b\n\n> Quoted.\n",
			(doc) => find(doc, byName("blockquote")),
			intoItem("a"),
		);
		expect(file).toBe("- a\n  > Quoted.\n- b\n");
	});

	test("a component needs a blank line so its item turns loose, and tight again when it leaves", () => {
		const into = drop(
			'- a\n- b\n\n<Callout icon="smarty">Note</Callout>\n',
			(doc) => find(doc, byName("callout")),
			intoItem("a"),
		);
		expect(into).toBe('- a\n\n  <Callout icon="smarty">Note</Callout>\n- b\n');
		const out = drop(
			into!,
			(doc) => find(doc, byName("callout")),
			(doc) => ({ kind: "sibling", parent: null, index: doc.childCount }),
		);
		expect(out).toBe('- a\n- b\n\n<Callout icon="smarty">Note</Callout>\n');
	});

	test("a code block leaves a nested item without touching its siblings", () => {
		const file = drop(
			"- a\n  - b\n    ```\n    x\n    ```\n  - c\n",
			(doc) => find(doc, byName("codeBlock")),
			(doc) => ({ kind: "sibling", parent: null, index: doc.childCount }),
		);
		expect(file).toBe("- a\n  - b\n  - c\n\n```\nx\n```\n");
	});

	test("headings and tables never enter an item, and nothing lands before an item's text", () => {
		const { doc } = load(`${NESTED}\n## Title\n`);
		const heading = find(doc, byName("heading"));
		const code = find(doc, byName("codeBlock"));
		const inItems = (source: number) =>
			dropPlacements(doc, source).filter(
				(placement) =>
					placement.kind === "sibling" &&
					placement.parent !== null &&
					doc.nodeAt(placement.parent)!.type.name === "listItem",
			);
		expect(inItems(heading)).toEqual([]);
		expect(inItems(code).length).toBe(4);
		const b = itemOf("b")(doc);
		expect(
			planDrop(doc, code, { kind: "sibling", parent: b, index: 0 }),
		).toBeNull();
	});

	test("every offered sibling placement is one the schema accepts", () => {
		const { doc } = load(
			`${NESTED}\n> Quote.\n\n<Callout icon="smarty">Note</Callout>\n\n| a | b |\n| - | - |\n| c | d |\n`,
		);
		for (const name of ["codeBlock", "blockquote", "callout", "table"]) {
			const source = find(doc, byName(name));
			const node = doc.nodeAt(source)!;
			for (const placement of dropPlacements(doc, source)) {
				if (placement.kind !== "sibling") continue;
				const parent =
					placement.parent === null ? doc : doc.nodeAt(placement.parent)!;
				if (parent.type.name === "list") continue;
				expect(
					parent.canReplaceWith(placement.index, placement.index, node.type),
				).toBe(true);
			}
		}
	});
});
