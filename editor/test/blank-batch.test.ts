import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { componentNodeName, schema } from "../src/mdx-doc/schema";
import { jsxAttributes } from "../src/mdx-doc/attributes";
import { placeOnBlank } from "../src/media/blank-batch";
import { settleBatch } from "../src/media/batch-outcome";
import { BAD, IMG } from "./upload-batch-fixture";
import { paragraph } from "./doc-fixture";

const blank = schema.nodes[componentNodeName("Image")].create({
	name: "Image",
	attributes: [{ kind: "string", name: "alt", value: "kept" }],
});

const state = () =>
	EditorState.create({
		doc: schema.nodes.doc.create(null, [
			paragraph("above"),
			blank,
			paragraph("below"),
		]),
	});

const AFTER_BLANK = 7 + blank.nodeSize;
const upload = (name: string) => ({
	files: [`${name}.avif`],
	identifiers: [name],
});

const names = (doc: EditorState["doc"]) =>
	doc.content.content.map((node) => String(node.attrs.name ?? node.type.name));

describe("a batch on a blank Image", () => {
	test("two or more done files turn the blank into one carousel", () => {
		const { insert } = settleBatch("blank-image", [IMG, BAD, IMG])!;
		const results = insert!.items.map((index) => upload(`img${index}`));
		const placed = placeOnBlank(state(), AFTER_BLANK, insert!, results)!;
		expect(names(placed.tr.doc)).toEqual([
			"paragraph",
			"Carousel",
			"paragraph",
		]);
		const carousel = placed.tr.doc.child(1);
		expect(carousel.childCount).toBe(2);
		expect(placed.end).toBe(7 + carousel.nodeSize);
		expect(() => placed.tr.doc.check()).not.toThrow();
	});

	test("one done image fills the blank and keeps its other props", () => {
		const { insert } = settleBatch("blank-image", [BAD, IMG])!;
		const placed = placeOnBlank(state(), AFTER_BLANK, insert!, [upload("a")])!;
		expect(names(placed.tr.doc)).toEqual(["paragraph", "Image", "paragraph"]);
		const attributes = jsxAttributes(placed.tr.doc.child(1));
		expect(attributes).toContainEqual({
			kind: "expression",
			name: "src",
			value: "a",
		});
		expect(attributes).toContainEqual({
			kind: "string",
			name: "alt",
			value: "kept",
		});
	});

	test("a carousel lands at the cards when the blank is gone", () => {
		const { insert } = settleBatch("blank-image", [IMG, IMG])!;
		const results = [upload("a"), upload("b")];
		const placed = placeOnBlank(state(), 7, insert!, results)!;
		expect(names(placed.tr.doc)).toEqual([
			"paragraph",
			"Carousel",
			"Image",
			"paragraph",
		]);
	});
});
