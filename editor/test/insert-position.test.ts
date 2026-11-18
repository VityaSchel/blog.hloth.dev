import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode, NodeType } from "prosemirror-model";
import { componentNodeName, schema } from "../src/mdx-doc/schema";
import { planInsertPosition } from "../src/chrome/insert-plan";
import type { Placement } from "../src/chrome/insertables";
import { allInsertables } from "../src/chrome/insertables";
import { createTable } from "../src/chrome/tables";
import { callout, paragraph } from "./doc-fixture";

const { nodes } = schema;
const IMAGE = nodes[componentNodeName("Image")];

const item = (...blocks: PmNode[]) => nodes.listItem.create(null, blocks);
const list = (...items: PmNode[]) => nodes.list.create(null, items);
const quote = (...blocks: PmNode[]) => nodes.blockquote.create(null, blocks);

const stateOf = (...blocks: PmNode[]) =>
	EditorState.create({ doc: nodes.doc.create(null, blocks) });

const startOf = (state: EditorState, text: string) => {
	let found = -1;
	state.doc.descendants((node, pos) => {
		if (found < 0 && node.isTextblock && node.textContent === text) found = pos;
		return found < 0;
	});
	return found;
};

const where = (
	state: EditorState,
	text: string,
	type: NodeType,
	placement: Placement,
	above = false,
) => {
	const plan = planInsertPosition(
		state,
		{ pos: startOf(state, text), above },
		type,
		placement,
	)!;
	const $at = state.doc.resolve(plan.from);
	return {
		replace: plan.to > plan.from,
		parent: $at.parent.type.name,
		index: $at.index(),
	};
};

describe("planInsertPosition (chrome §7.5.1)", () => {
	test("a top-level paragraph: below, or above", () => {
		const state = stateOf(paragraph("one"), paragraph("two"));
		expect(where(state, "one", nodes.heading, "nest")).toEqual({
			replace: false,
			parent: "doc",
			index: 1,
		});
		expect(where(state, "two", IMAGE, "top", true)).toMatchObject({
			parent: "doc",
			index: 1,
		});
	});

	test("a list item takes a Code block inside, an Image after the list", () => {
		const state = stateOf(
			list(item(paragraph("a")), item(paragraph("b"))),
			paragraph("end"),
		);
		expect(where(state, "a", nodes.codeBlock, "nest")).toEqual({
			replace: false,
			parent: "listItem",
			index: 1,
		});
		expect(where(state, "a", IMAGE, "top")).toEqual({
			replace: false,
			parent: "doc",
			index: 1,
		});
	});

	test("a quote holds a Table only after it, a callout takes a list inside", () => {
		const quoted = stateOf(quote(paragraph("q")), paragraph("end"));
		expect(where(quoted, "q", nodes.table, "top")).toMatchObject({
			parent: "doc",
			index: 1,
		});
		const noted = stateOf(callout(paragraph("c")), paragraph("end"));
		expect(where(noted, "c", nodes.list, "nest")).toMatchObject({
			parent: componentNodeName("Callout"),
			index: 1,
		});
	});

	test("a table cell inserts after the table", () => {
		const state = stateOf(createTable(2, 2), paragraph("end"));
		let cell = -1;
		state.doc.descendants((node, pos) => {
			if (cell < 0 && node.type.name === "tableCell") cell = pos;
			return cell < 0;
		});
		const plan = planInsertPosition(
			state,
			{ pos: cell },
			nodes.heading,
			"nest",
		)!;
		expect(state.doc.resolve(plan.from).parent.type.name).toBe("doc");
		expect(state.doc.resolve(plan.from).index()).toBe(1);
	});

	test("an empty origin is replaced for every kind", () => {
		for (const row of allInsertables) {
			if (row.kind !== "block") continue;
			const state = stateOf(
				paragraph("before"),
				paragraph(""),
				paragraph("after"),
			);
			const node = row.create();
			const plan = planInsertPosition(
				state,
				{ pos: 8 },
				node.type,
				row.placement,
			)!;
			expect([row.label, plan]).toEqual([row.label, { from: 8, to: 10 }]);
		}
	});

	test("an origin holding only /query is replaced", () => {
		const state = stateOf(paragraph("x"), paragraph("/ta"));
		const pos = 3;
		const plan = planInsertPosition(
			state,
			{ pos, slash: { from: 4, to: 7 } },
			nodes.table,
			"top",
		);
		expect(plan).toEqual({ from: 3, to: 8 });
		const kept = planInsertPosition(
			stateOf(paragraph("x"), paragraph("so /ta")),
			{ pos, slash: { from: 7, to: 10 } },
			nodes.table,
			"top",
		);
		expect(kept).toEqual({ from: 11, to: 11 });
	});
});
