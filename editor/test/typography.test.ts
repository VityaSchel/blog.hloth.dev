import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { stringifyMdx } from "../src/mdx-doc/processor";
import { mdastFromDoc } from "../src/mdx-doc/to-mdast";
import { schema } from "../src/mdx-doc/schema";
import { smartTypography } from "../src/plugins/smart-typography";
import { hostsBlockComponent, unravels } from "../src/nodeviews/paragraph";
import { docOf } from "./doc-fixture";

const stateOf = (source: string) =>
	EditorState.create({
		doc: docOf(source),
		plugins: [smartTypography()],
	});

const glyphs = (doc: PmNode) => {
	const found: string[] = [];
	doc.descendants((node) => {
		const mark = schema.marks.glyph.isInSet(node.marks);
		if (node.isText && mark) found.push(`${mark.attrs.source}→${node.text}`);
	});
	return found;
};

describe("smart typography matches the page", () => {
	test("quotes, ellipses and dashes become their typographic glyphs in the text", () => {
		const { doc } = stateOf('Don\'t stop... now -- "fine"\n');
		expect(glyphs(doc)).toEqual(["'→’", "...→…", "--→—", '"→“', '"→”']);
		expect(doc.textContent).toBe("Don’t stop… now — “fine”");
	});

	test("the source characters come back when the document is written", () => {
		const source = 'Don\'t stop... now -- "fine"\n';
		const { doc } = stateOf(source);
		expect(stringifyMdx(mdastFromDoc(doc))).toBe(source);
	});

	test("inline code and code blocks keep their characters", () => {
		expect(glyphs(stateOf("`it's` fine\n\n```\ndon't\n```\n").doc)).toEqual([]);
	});

	test("typing and marking code update only the edited block", () => {
		let state = stateOf("Don't\n\nWon't\n");
		state = state.apply(state.tr.insertText("'", 1));
		expect(glyphs(state.doc)).toEqual(["'→‘", "'→’", "'→’"]);
		state = state.apply(state.tr.addMark(1, 7, schema.marks.code.create()));
		expect(glyphs(state.doc)).toEqual(["'→’"]);
		expect(state.doc.firstChild!.textContent).toBe("'Don't");
	});

	test("typing three dots turns them into an ellipsis", () => {
		let state = stateOf("Wait\n");
		for (const dot of "...")
			state = state.apply(
				state.tr.insertText(dot, state.doc.firstChild!.content.size + 1),
			);
		expect(state.doc.firstChild!.textContent).toBe("Wait…");
	});
});

describe("paragraphs render like MDX", () => {
	const paragraphOf = (source: string) => docOf(source).firstChild!.firstChild!;

	test("a block component written inline splits the paragraph like the page", () => {
		const paragraph = paragraphOf(
			'<Callout icon="smarty">\n\tNote.<Callout icon="gpl">**Big**</Callout>\n</Callout>\n',
		);
		expect(hostsBlockComponent(paragraph)).toBe(true);
		expect(unravels(paragraph)).toBe(false);
	});

	test("a paragraph holding only JSX unwraps like MDX", () => {
		const paragraph = paragraphOf(
			'<Callout icon="jojo">\n\t<sup>nani</sup>\n</Callout>\n',
		);
		expect(unravels(paragraph)).toBe(true);
		expect(hostsBlockComponent(paragraph)).toBe(false);
	});
});
