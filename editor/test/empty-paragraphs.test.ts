import { describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import { parseMdx } from "../src/mdx-doc/processor";
import { schema } from "../src/mdx-doc/schema";
import {
	dropEmptyParagraph,
	emptyParagraphAtCaret,
	insertAfterBlock,
} from "../src/chrome/blocks";
import { callout, find, markdownOf, run } from "./doc-fixture";

const { blockquote, list, listItem, paragraph } = schema.nodes;

const quoteWithBlank = () =>
	schema.nodes.doc.create(null, [
		blockquote.create(null, [
			list.create({ ordered: false }, [
				listItem.create(null, paragraph.create(null, schema.text("item"))),
			]),
			paragraph.create(),
			paragraph.create(null, schema.text("after")),
		]),
		paragraph.create(),
	]);

describe("empty paragraphs", () => {
	test("an empty paragraph in a quote writes no extra blank lines and keeps the list tight", () => {
		const state = EditorState.create({ doc: quoteWithBlank() });
		const written = markdownOf(state.doc);
		expect(written).toBe("> - item\n>\n> after");
		const reparsed = parseMdx(written);
		const quote = reparsed.children[0];
		expect(quote.type === "blockquote" && quote.children[0]).toMatchObject({
			type: "list",
			spread: false,
		});
	});

	test("a block picked from / on an empty line replaces that line", () => {
		const doc = quoteWithBlank();
		const at = find(doc, (node) => node.type === paragraph && !node.childCount);
		let state = EditorState.create({
			doc,
			selection: TextSelection.create(doc, at + 1),
		});
		const emptied = emptyParagraphAtCaret(state);
		expect(emptied).not.toBeNull();
		state = run(
			run(
				state,
				insertAfterBlock(callout(paragraph.create(null, schema.text("note")))),
			),
			dropEmptyParagraph(emptied!),
		);
		expect(markdownOf(state.doc)).toBe(
			"> - item\n>\n> <Callout>\n>   note\n> </Callout>\n>\n> after",
		);
	});
});
