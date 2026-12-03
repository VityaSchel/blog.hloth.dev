import { describe, expect, test } from "bun:test";
import "./dom";
import type { EditorState } from "prosemirror-state";
import { schema } from "../src/mdx-doc/schema";
import { structuralKeys } from "../src/plugins/keys";
import { attempt, caretState, paragraph } from "./doc-fixture";

const press = (state: EditorState, key: string) =>
	attempt(state, structuralKeys[key]);

describe("keys that leave the editor or a block", () => {
	test("Tab outside lists, tables and code lets focus move on", () => {
		const doc = schema.nodes.doc.create(null, paragraph("text"));
		expect(press(caretState(doc, 2), "Tab").handled).toBe(false);
		expect(press(caretState(doc, 2), "Shift-Tab").handled).toBe(false);
	});

	test("Tab in a list item stays in the editor", () => {
		const item = schema.nodes.listItem.create(null, paragraph("one"));
		const list = schema.nodes.list.create({ ordered: false }, item);
		const doc = schema.nodes.doc.create(null, list);
		expect(press(caretState(doc, 3), "Tab").handled).toBe(true);
	});

	test("Escape collapses a text range to its head", () => {
		const doc = schema.nodes.doc.create(null, paragraph("some text"));
		const { handled, state: next } = press(caretState(doc, 2, 6), "Escape");
		expect(handled).toBe(true);
		expect(next.selection.empty).toBe(true);
		expect(next.selection.head).toBe(6);
	});

	test("Enter at the end of a caption opens a paragraph after the figure", () => {
		const image = schema.nodes.image.create(
			{ name: "Image", attributes: [] },
			paragraph("Caption"),
		);
		const doc = schema.nodes.doc.create(null, [image, paragraph("after")]);
		const end = 2 + "Caption".length;
		const { handled, state: next } = press(caretState(doc, end), "Enter");
		expect(handled).toBe(true);
		expect(next.doc.childCount).toBe(3);
		expect(next.doc.child(1).type).toBe(schema.nodes.paragraph);
		expect(next.doc.child(1).content.size).toBe(0);
		expect(next.selection.$from.parent).toBe(next.doc.child(1));
	});

	test("Enter at the end of a carousel picture's caption opens a paragraph after the carousel", () => {
		const picture = (caption?: string) =>
			schema.nodes.image.create(
				{ name: "Image", attributes: [] },
				caption ? paragraph(caption) : null,
			);
		const carousel = schema.nodes.carousel.create({ name: "Carousel" }, [
			picture("Caption"),
			picture(),
		]);
		const doc = schema.nodes.doc.create(null, [carousel, paragraph("after")]);
		const end = 3 + "Caption".length;
		const { handled, state: next } = press(caretState(doc, end), "Enter");
		expect(handled).toBe(true);
		expect(next.doc.child(0).eq(carousel)).toBe(true);
		expect(next.doc.child(1).type).toBe(schema.nodes.paragraph);
		expect(next.doc.child(1).content.size).toBe(0);
		expect(next.selection.$from.parent).toBe(next.doc.child(1));
	});
});
