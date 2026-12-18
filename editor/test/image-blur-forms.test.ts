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

const file = (body: string) =>
	`import a from "./a.avif";\n\nIntro\n\n${body}\n\nOutro\n`;

const convert = (body: string, from: string, to: ImageForm) => {
	const baseline = createBaseline(file(body));
	const doc = docFromBaseline(baseline);
	const state = run(
		EditorState.create({ doc }),
		convertImageForm(find(doc, byName(from)), to),
	);
	return serializeDoc(state.doc, baseline);
};

const IMAGE = '<Image src={a} alt="A cat" blur />';
const wrapped = (tag: string, items: string[]) =>
	`<${tag}>\n${items.map((item) => `\t${item}`).join("\n")}\n</${tag}>`;
const PAIR = ['<Image src={a} alt="A" blur />', '<Image src={a} alt="B" />'];

describe("blur rides along with every form change", () => {
	test.each([
		["panorama", "Panorama"],
		["carousel", "Carousel"],
		["gallery", "Gallery"],
	] as const)("Turn into %s keeps blur and back again", (form, tag) => {
		const there = convert(IMAGE, "image", form);
		expect(there).toBe(file(wrapped(tag, [IMAGE])));
		const back = convert(wrapped(tag, [IMAGE]), form, "image");
		expect(back).toBe(file(IMAGE));
	});

	test("Carousel ⇄ Gallery keeps each item's blur and nothing else", () => {
		expect(convert(wrapped("Carousel", PAIR), "carousel", "gallery")).toBe(
			file(wrapped("Gallery", PAIR)),
		);
		expect(convert(wrapped("Gallery", PAIR), "gallery", "carousel")).toBe(
			file(wrapped("Carousel", PAIR)),
		);
	});
});
