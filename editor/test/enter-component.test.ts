import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, NodeSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { chromeRequests, pendingRequest } from "../src/plugins/chrome";
import { paragraph } from "./doc-fixture";
import { guardKey, keyEvent, selectedCallout } from "./key-fixture";

const childNames = (doc: PmNode) =>
	Array.from(
		{ length: doc.childCount },
		(_, index) => doc.child(index).type.name,
	);

describe("Enter on a selected component", () => {
	const enter = (state: EditorState) =>
		guardKey(
			EditorState.create({
				doc: state.doc,
				selection: state.selection,
				plugins: [chromeRequests()],
			}),
			keyEvent("Enter"),
		).state;

	test("Enter on a selected component with settings opens them", () => {
		const after = enter(selectedCallout());
		expect(childNames(after.doc)).toEqual(["callout", "paragraph"]);
		expect(pendingRequest(after)).toBe("inspect");
	});

	test("Enter on a selected component without settings adds a paragraph after it", () => {
		const doc = schema.nodes.doc.create(null, [
			schema.nodes.attachments.create(null, paragraph("x")),
			paragraph(""),
		]);
		const after = enter(
			EditorState.create({ doc, selection: NodeSelection.create(doc, 0) }),
		);
		expect(childNames(after.doc)).toEqual([
			"attachments",
			"paragraph",
			"paragraph",
		]);
		expect(after.selection.from).toBe(after.doc.child(0).nodeSize + 1);
	});
});
