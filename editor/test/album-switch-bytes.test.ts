import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import {
	convertImageForm,
	type ImageForm,
} from "../src/chrome/image-conversions";
import { jsxAttributes, withAttribute } from "../src/mdx-doc/attributes";
import { byName, find, run } from "./doc-fixture";

const switched = (source: string, from: ImageForm, to: ImageForm) => {
	const baseline = createBaseline(source);
	const doc = docFromBaseline(baseline);
	const pos = find(doc, byName(from));
	const state = run(EditorState.create({ doc }), convertImageForm(pos, to));
	return { state, pos, file: serializeDoc(state.doc, baseline), baseline };
};

const swapped = (source: string) =>
	source.includes("<Carousel")
		? source.replace("<Carousel", "<Gallery").replace("</Carousel", "</Gallery")
		: source
				.replace("<Gallery", "<Carousel")
				.replace("</Gallery", "</Carousel");

const post = (items: string, tail = "") =>
	`import one from "./one.avif";\nimport two from "./two.avif";\n\nIntro.\n\n<Carousel>\n${items}\n</Carousel>\n\nOutro.\n${tail}`;

const NOTED = post(
	[
		"\t<Image",
		"\t\tsrc={one}",
		'\t\talt="one"',
		"\t>",
		"\t\tThe *wicked* costume[^note] and a [thing][ref], kept on\\",
		"\t\ttwo lines \\_as is_",
		"\t</Image>",
		"\t<Image alt='two' src={two} />",
	].join("\n"),
	"\n[^note]: The note.\n\n[ref]: https://example.org\n",
);

const SPACED = post(
	[
		'\t<Image src={one} alt="one" />',
		"",
		"    <Image src={two} alt='two' />",
		"\t",
		"\t<Video src={two} />",
	].join("\n"),
);

const NESTED = [
	'import one from "./one.avif";',
	"",
	"Intro.",
	"",
	'<Callout icon="smarty">',
	"\tNote.",
	"",
	"\t<Carousel>",
	"\t\t<Image alt='one' src={one}>",
	"\t\t\tA caption[^note]",
	"\t\t</Image>",
	"",
	'\t\t<Image src={one} alt="two" />',
	"\t</Carousel>",
	"</Callout>",
	"",
	"[^note]: The note.",
	"",
].join("\n");

const ALBUMS: [string, string][] = [
	["footnote and link references in a caption", NOTED],
	["blank lines and odd indents between items", SPACED],
	["an album inside a callout", NESTED],
];

describe("switching an album changes only its two tags", () => {
	test.each(ALBUMS)("%s", (_, source) => {
		const there = switched(source, "carousel", "gallery");
		expect(there.file).toBe(swapped(source));
		const back = switched(there.file, "gallery", "carousel");
		expect(back.file).toBe(source);
	});

	test("an item edited in the same save leaves the others' bytes", () => {
		const { state, pos, baseline } = switched(NOTED, "carousel", "gallery");
		const second = state.doc.nodeAt(pos)!.child(1) as PmNode;
		const at = pos + 1 + state.doc.nodeAt(pos)!.child(0).nodeSize;
		const attributes = withAttribute(jsxAttributes(second), "alt", {
			kind: "string",
			value: "new",
		});
		const edited = state.tr.setNodeAttribute(at, "attributes", attributes);
		expect(serializeDoc(edited.doc, baseline)).toBe(
			swapped(NOTED).replace("alt='two'", 'alt="new"'),
		);
	});

	test("a caption on its own line stays, with its layout, both ways", () => {
		const gallery = swapped(NOTED).replace(
			"<Gallery>",
			'<Gallery\n\tcaption={"Two\\nlines"}\n>',
		);
		const there = switched(gallery, "gallery", "carousel").file;
		expect(there).toBe(swapped(gallery));
		expect(switched(there, "carousel", "gallery").file).toBe(gallery);
	});

	test("another attribute on the tag is kept both ways", () => {
		const carousel = NOTED.replace("<Carousel>", '<Carousel id="pets">');
		const there = switched(carousel, "carousel", "gallery").file;
		expect(there).toBe(swapped(carousel));
		expect(switched(there, "gallery", "carousel").file).toBe(carousel);
	});
});
