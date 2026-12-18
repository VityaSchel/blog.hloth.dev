import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import {
	convertImageForm,
	type ImageForm,
} from "../src/chrome/image-conversions";
import { byName, find, run } from "./doc-fixture";

const switched = (source: string, from: ImageForm, to: ImageForm) => {
	const baseline = createBaseline(source);
	const doc = docFromBaseline(baseline);
	const pos = find(doc, byName(from));
	const state = run(EditorState.create({ doc }), convertImageForm(pos, to));
	return serializeDoc(state.doc, baseline);
};

describe("one image with a footnote in its caption keeps its layout", () => {
	const alone = [
		"Intro.",
		"",
		"<Image",
		"\tsrc={one}",
		"\talt='one'",
		">",
		"\tThe *wicked* costume[^note]",
		"</Image>",
		"",
		"[^note]: The note.",
		"",
	].join("\n");
	const wrapped = (tag: string) =>
		alone.replace(
			/<Image[^]*<\/Image>/,
			(image) => `<${tag}>\n${image.replace(/^/gm, "\t")}\n</${tag}>`,
		);

	test.each([
		["image", "gallery", alone, wrapped("Gallery")],
		["image", "panorama", alone, wrapped("Panorama")],
		["gallery", "panorama", wrapped("Gallery"), wrapped("Panorama")],
		["panorama", "carousel", wrapped("Panorama"), wrapped("Carousel")],
		["gallery", "image", wrapped("Gallery"), alone],
	] as [ImageForm, ImageForm, string, string][])(
		"%s to %s",
		(from, to, before, after) => expect(switched(before, from, to)).toBe(after),
	);
});
