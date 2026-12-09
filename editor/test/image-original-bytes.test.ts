import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { convertImageForm } from "../src/chrome/image-conversions";
import { albumAt, moveItemOut } from "../src/media/carousel";
import { byName, byText, find, run } from "./doc-fixture";

const HEAD = '---\ntitle: "Originals"\n---\n\n';
const importsOf = (hash: string, name: string) =>
	[
		`import ${name} from "./${hash}.avif";`,
		`import ${name}Original from "./${hash}-original.jpg?url&no-inline";`,
	].join("\n");
const imageOf = (name: string, alt: string) =>
	`<Image src={${name}} alt="${alt}" original={${name}Original} />`;

const ONE = importsOf("a47d9fb733594a52", "imga47d9fb73");
const TWO = importsOf("f0a77f269fae089b", "imgf0a77f269");
const FIRST = imageOf("imga47d9fb73", "A man leaning on a tree");
const SECOND = imageOf("imgf0a77f269", "A square picture");
const SOURCE = `${HEAD}Intro.\n\n${ONE}\n\n${FIRST}\n\nMiddle.\n\nOutro.\n`;

const open = (source: string) => {
	const baseline = createBaseline(source);
	return {
		baseline,
		state: EditorState.create({ doc: docFromBaseline(baseline) }),
	};
};

const tabbed = (text: string) => text.replace(/^/gm, "\t");

describe("an image's original import follows the image", () => {
	test("the source reads back byte for byte", () => {
		const { baseline, state } = open(SOURCE);
		expect(serializeDoc(state.doc, baseline)).toBe(SOURCE);
	});

	test("moving the image below keeps both imports, in order", () => {
		const { baseline, state } = open(SOURCE);
		const at = find(state.doc, byName("image"));
		const image = state.doc.nodeAt(at)!;
		const outro = find(state.doc, byText("paragraph", "Outro."));
		const end = outro + state.doc.nodeAt(outro)!.nodeSize;
		const tr = state.tr.insert(end, image).delete(at, at + image.nodeSize);
		expect(serializeDoc(tr.doc, baseline)).toBe(
			`${HEAD}Intro.\n\nMiddle.\n\nOutro.\n\n${ONE}\n\n${FIRST}\n`,
		);
	});

	test("deleting the image drops its original import with the source import", () => {
		const { baseline, state } = open(SOURCE);
		const at = find(state.doc, byName("image"));
		const tr = state.tr.delete(at, at + state.doc.nodeAt(at)!.nodeSize);
		expect(serializeDoc(tr.doc, baseline)).toBe(
			`${HEAD}Intro.\n\nMiddle.\n\nOutro.\n`,
		);
	});

	for (const [form, tag] of [
		["carousel", "Carousel"],
		["gallery", "Gallery"],
	] as const)
		test(`wrapping it in a ${form} keeps the original and its import`, () => {
			const wrapped = SOURCE.replace(
				FIRST,
				`<${tag}>\n${tabbed(FIRST)}\n</${tag}>`,
			);
			const { baseline, state } = open(SOURCE);
			const next = run(
				state,
				convertImageForm(find(state.doc, byName("image")), form),
			);
			expect(serializeDoc(next.doc, baseline)).toBe(wrapped);
		});

	test("Move out of a gallery keeps the picture's original", () => {
		const album = `${HEAD}${ONE}\n${TWO}\n\n<Gallery>\n\t${FIRST}\n\t${SECOND}\n</Gallery>\n\nOutro.\n`;
		const { baseline, state } = open(album);
		const gallery = albumAt(state.doc, find(state.doc, byName("gallery")))!;
		const tr = moveItemOut(state, gallery, 1)!;
		expect(serializeDoc(tr.doc, baseline)).toBe(
			`${HEAD}${ONE}\n${TWO}\n\n<Gallery>\n\t${FIRST}\n</Gallery>\n\n${SECOND}\n\nOutro.\n`,
		);
	});
});
