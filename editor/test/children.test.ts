import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { childrenOf } from "../src/mdx-doc/to-mdast";
import { edited, paragraph, withChildren } from "./doc-fixture";

const editChildren = (
	source: string,
	edit: (children: PmNode[]) => PmNode[],
	path: number[] = [0],
) => edited(source, path, (node) => withChildren(edit(childrenOf(node)))(node));

const INDENTED = `<Callout icon="a">\n\tOne.\n</Callout>\n`;

describe("children added to a component with children", () => {
	test("take the indent of the existing children", () => {
		expect(
			editChildren(INDENTED, (children) => [...children, paragraph("Two.")]),
		).toBe(`<Callout icon="a">\n\tOne.\n\n\tTwo.\n</Callout>\n`);
	});

	test("stay unindented next to unindented children", () => {
		const source = `<Callout icon="a">\nOne.\n</Callout>\n`;
		expect(
			editChildren(source, (children) => [...children, paragraph("Two.")]),
		).toBe(`<Callout icon="a">\nOne.\n\nTwo.\n</Callout>\n`);
	});

	test("stay a separate block when inserted first", () => {
		expect(
			editChildren(INDENTED, (children) => [paragraph("Zero."), ...children]),
		).toBe(`<Callout icon="a">\n\tZero.\n\n\tOne.\n</Callout>\n`);
	});

	test("take the nested indent inside a nested component", () => {
		const source = `<Callout icon="a">\n\t<Callout icon="b">\n\t\tOne.\n\t</Callout>\n</Callout>\n`;
		expect(
			editChildren(
				source,
				(children) => [...children, paragraph("Two.")],
				[0, 0],
			),
		).toBe(
			`<Callout icon="a">\n\t<Callout icon="b">\n\t\tOne.\n\n\t\tTwo.\n\t</Callout>\n</Callout>\n`,
		);
	});
});

describe("children removed or moved inside a component", () => {
	const source = `<Callout icon="a">\n\tOne.\n\n\tTwo.\n\n\tThree.\n</Callout>\n`;

	test("a deleted middle child leaves no bytes behind", () => {
		expect(editChildren(source, ([first, , third]) => [first, third])).toBe(
			`<Callout icon="a">\n\tOne.\n\n\tThree.\n</Callout>\n`,
		);
	});

	test("a deleted last child leaves no bytes behind", () => {
		expect(editChildren(source, ([first, second]) => [first, second])).toBe(
			`<Callout icon="a">\n\tOne.\n\n\tTwo.\n</Callout>\n`,
		);
	});

	test("swapped children are written once each", () => {
		expect(
			editChildren(source, ([first, second, third]) => [third, first, second]),
		).toBe(`<Callout icon="a">\n\tThree.\n\n\tOne.\n\n\tTwo.\n</Callout>\n`);
	});
});
