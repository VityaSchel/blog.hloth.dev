import { describe, expect, test } from "bun:test";
import { NodeSelection, TextSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { stringifyMdx } from "../src/mdx-doc/processor";
import { mdastFromDoc } from "../src/mdx-doc/to-mdast";
import { serializeDoc } from "../src/mdx-doc/serialize";
import {
	definitionAround,
	footnoteOrdinal,
	footnotesIn,
	insertFootnote,
	isInFootnotes,
	revealReference,
} from "../src/footnotes";
import { slashQuery } from "../src/plugins/chrome";
import { caretAfter, loaded } from "./footnotes-fixture";
import { docOf, paragraph, run, textPos } from "./doc-fixture";
import { keyCommand } from "./key-fixture";

const POST = [
	"First[^b] then[^a].",
	"[^a]: Alpha note.",
	"Middle.",
	"> Quote[^c].",
	"[^b]: Beta note.",
	"End.",
	"[^c]: Gamma note.\n",
].join("\n\n");

const labels = (doc: PmNode) => {
	const found: string[] = [];
	doc.lastChild?.forEach((child) => found.push(child.attrs.identifier));
	return found;
};

describe("footnotes section", () => {
	test("definitions are ordered by first reference, like the page", () => {
		const { state } = loaded(POST);
		expect(labels(state.doc)).toEqual(["b", "a", "c"]);
		expect(footnoteOrdinal(state.doc, "b")).toBe(1);
		expect(footnoteOrdinal(state.doc, "c")).toBe(3);
	});

	test("unchanged mid-file definitions stay where they were, a new one goes to the end", () => {
		const { baseline, state } = loaded(POST);
		expect(serializeDoc(state.doc, baseline)).toBe(POST);
		const inserted = run(caretAfter(state, "Middle"), insertFootnote);
		expect(labels(inserted.doc)).toEqual(["b", "a", "1", "c"]);
		const typed = inserted.apply(inserted.tr.insertText("New."));
		expect(serializeDoc(typed.doc, baseline)).toBe(
			`${POST.replace("Middle.", "Middle[^1].")}\n[^1]: New.\n`,
		);
	});

	test("definitions at the end of the file stay after new article blocks", () => {
		const { baseline, state } = loaded(POST);
		const end = textPos(state.doc, "End.") + "End.".length + 1;
		const added = state.apply(state.tr.insert(end, paragraph("Added.")));
		expect(serializeDoc(added.doc, baseline)).toBe(
			POST.replace("End.\n\n", "End.\n\nAdded.\n\n"),
		);
	});

	test("moving a reference reorders the section but never the file", () => {
		const { baseline, state } = loaded(POST);
		const from = textPos(state.doc, "End.");
		const moved = state.apply(
			state.tr.insert(
				from,
				schema.nodes.footnoteReference.create({ identifier: "z" }),
			),
		);
		expect(labels(moved.doc)).toEqual(["b", "a", "c"]);
		const [first] = footnotesIn(state.doc).references.get("c")!;
		const node = state.doc.nodeAt(first)!;
		const swapped = state.apply(
			state.tr.delete(first, first + 1).insert(1, node),
		);
		expect(labels(swapped.doc)).toEqual(["c", "b", "a"]);
		expect(serializeDoc(swapped.doc, baseline)).toBe(
			POST.replace("Quote[^c]", "Quote").replace("First", "[^c]First"),
		);
	});

	test("the trailing paragraph sits before the section", () => {
		const { state } = loaded("A[^a].\n\n> Q\n\n[^a]: x\n", true);
		const last = state.doc.child(state.doc.childCount - 2);
		expect(last.type.name).toBe("paragraph");
		expect(last.content.size).toBe(0);
		expect(state.doc.lastChild!.type.name).toBe("footnotes");
	});

	test("Enter inside a definition adds a paragraph to the same definition", () => {
		const { state } = loaded(POST);
		const Enter = keyCommand("Enter");
		const once = run(caretAfter(state, "Beta"), Enter);
		const definition = once.doc.lastChild!.firstChild!;
		expect(definition.childCount).toBe(2);
		expect(labels(once.doc)).toEqual(["b", "a", "c"]);
		const twice = run(once, Enter);
		const empty = twice.selection.$from.before() - 1;
		const inEmpty = twice.apply(
			twice.tr.setSelection(TextSelection.create(twice.doc, empty)),
		);
		expect(inEmpty.selection.$from.parent.content.size).toBe(0);
		const again = run(inEmpty, Enter);
		expect(labels(again.doc)).toEqual(["b", "a", "c"]);
		expect(again.doc.lastChild!.firstChild!.childCount).toBe(4);
	});

	test("the slash menu never opens inside a definition", () => {
		const { state } = loaded(POST);
		const inside = caretAfter(state, "Alpha");
		const typed = inside.apply(inside.tr.insertText("/"));
		expect(slashQuery(typed, typed.selection.from - 1)).toBeNull();
		expect(run(inside, insertFootnote)).toBe(inside);
		const outside = caretAfter(state, "Middle.");
		const main = outside.apply(outside.tr.insertText("/"));
		expect(slashQuery(main, main.selection.from - 1)).toBe("");
	});

	test("handle helpers see definitions and reveal their reference", () => {
		const { state } = loaded(POST);
		const section = state.doc.lastChild!;
		const blockPos = state.doc.content.size - section.nodeSize + 2;
		expect(definitionAround(state.doc.resolve(blockPos))).toBe("b");
		expect(isInFootnotes(state.doc, blockPos)).toBe(true);
		expect(isInFootnotes(state.doc, 0)).toBe(false);
		const revealed = run(state, revealReference("c"));
		expect(revealed.selection instanceof NodeSelection).toBe(true);
		expect(revealed.doc.nodeAt(revealed.selection.from)!.attrs.identifier).toBe(
			"c",
		);
	});

	test("the mdast keeps definitions at their source positions", () => {
		const doc = docOf(POST);
		expect(doc.lastChild!.type.name).toBe("footnotes");
		expect(stringifyMdx(mdastFromDoc(doc))).toBe(POST);
	});

	test("definitions holding more than paragraphs stay opaque in place", () => {
		const source = "A[^x].\n\n[^x]: Note.\n\n    - item\n";
		const { baseline, state } = loaded(source);
		expect(state.doc.lastChild!.type.name).toBe("unknownBlock");
		expect(serializeDoc(state.doc, baseline)).toBe(source);
	});
});
