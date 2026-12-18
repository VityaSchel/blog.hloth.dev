import { describe, expect, test } from "bun:test";
import "./dom";
import type { Node } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { editorInputRules } from "../src/plugins/input-rules";
import { chromeRequests, pendingRequest } from "../src/plugins/chrome";
import { find, paragraph, typedState } from "./doc-fixture";

const typeSlashAfter = (text: string) =>
	typeSlashAt(schema.nodes.doc.create(null, paragraph(text)), text.length + 1);

const typeSlashAt = (doc: Node, pos: number) =>
	pendingRequest(
		typedState(doc, "/", [editorInputRules(), chromeRequests()], pos),
	);

describe("slash menu trigger", () => {
	test("opens at the start of a paragraph, after a space or after a sentence", () => {
		expect(typeSlashAfter("")).toMatchObject({ slash: 1 });
		expect(typeSlashAfter("word ")).toMatchObject({ slash: 6 });
		expect(typeSlashAfter("ex eat.")).toMatchObject({ slash: 8 });
		expect(typeSlashAfter("(see this)")).toMatchObject({ slash: 11 });
	});

	test("stays closed inside words and URLs", () => {
		expect(typeSlashAfter("and")).toBeNull();
		expect(typeSlashAfter("https:")).toBeNull();
		expect(typeSlashAfter("https:/")).toBeNull();
	});

	test("never opens inside a footnote definition", () => {
		const definition = schema.nodes.footnoteDefinition.create(
			{ identifier: "1" },
			paragraph("note "),
		);
		const doc = schema.nodes.doc.create(null, [
			paragraph("body "),
			schema.nodes.footnotes.create(null, definition),
		]);
		const note = find(
			doc,
			(node) => node.isTextblock && node.textContent === "note ",
		);
		const end = note + 1 + doc.nodeAt(note)!.content.size;
		expect(typeSlashAt(doc, end)).toBeNull();
		expect(typeSlashAt(doc, 6)).toMatchObject({ slash: 6 });
	});
});
