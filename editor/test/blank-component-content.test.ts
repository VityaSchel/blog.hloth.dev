import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { schema } from "../src/mdx-doc/schema";
import { createBaseline } from "../src/mdx-doc/serialize";
import { serializeBlock } from "../src/mdx-doc/serialize/block";
import { body, carouselPos, FRONT, load, THREE } from "./carousel-fixture";

const withEmptyCaption = (state: EditorState) =>
	state.apply(
		state.tr.insert(carouselPos(state) + 2, schema.nodes.paragraph.create()),
	);

describe("blank component content", () => {
	test("an item holding only an empty paragraph stays self-closing", () => {
		const { baseline, state } = load(THREE);
		const edited = withEmptyCaption(state);
		expect(body(edited, baseline)).toBe(THREE);
		const image = edited.doc.nodeAt(carouselPos(edited) + 1)!;
		expect(serializeBlock(image, baseline.markers)).toBe(
			'<Image src={one} alt="a" />',
		);
	});

	test("undo after a saved empty caption gives back the original bytes", () => {
		const { baseline, state } = load(THREE);
		const saved = createBaseline(
			FRONT + body(withEmptyCaption(state), baseline),
		);
		expect(body(state, saved)).toBe(THREE);
	});

	test("an edited image with an empty body is written self-closing", () => {
		const source =
			'<Carousel>\n\t<Image src={one} alt="a">\n\n\t</Image>\n\t<Image src={one} alt="b" />\n</Carousel>\n';
		const { baseline, state } = load(source);
		const at = carouselPos(state) + 1;
		const image = state.doc.nodeAt(at)!;
		const attributes = (
			image.attrs.attributes as { name: string; value: string }[]
		).map((attribute) =>
			attribute.name === "alt" ? { ...attribute, value: "z" } : attribute,
		);
		const edited = state.apply(
			state.tr.setNodeMarkup(at, undefined, { ...image.attrs, attributes }),
		);
		expect(body(edited, baseline)).toBe(
			'<Carousel>\n\t<Image src={one} alt="z" />\n\t<Image src={one} alt="b" />\n</Carousel>\n',
		);
	});
});
