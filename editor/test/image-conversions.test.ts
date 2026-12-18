import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection } from "prosemirror-state";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import {
	convertImageForm,
	imageFormEntries,
	imageHostAt,
	type ImageForm,
} from "../src/chrome/image-conversions";
import { attempt } from "./doc-fixture";

const IMPORT = 'import img from "./a.png";\n\n';

const fileOf = (body: string) => `${IMPORT}Intro\n\n${body}\n\nOutro\n`;

const hostPos = (source: string) => {
	const doc = docFromBaseline(createBaseline(source));
	return doc.child(0).nodeSize;
};

const convert = (body: string, form: ImageForm, at?: number) => {
	const source = fileOf(body);
	const baseline = createBaseline(source);
	const state = EditorState.create({ doc: docFromBaseline(baseline) });
	const { handled: ok, state: next } = attempt(
		state,
		convertImageForm(at ?? hostPos(source), form),
	);
	return { ok, state: next, file: serializeDoc(next.doc, baseline) };
};

const IMAGE = '<Image src={img} alt="A cat" />';
const CAPTIONED = '<Image src={img} alt="A cat">\n\tCaption **bold**\n</Image>';
const PANORAMA = '<Panorama>\n\t<Image src={img} alt="A cat" />\n</Panorama>';
const CAROUSEL = '<Carousel>\n\t<Image src={img} alt="A cat" />\n</Carousel>';
const CAPTIONED_PANORAMA =
	'<Panorama>\n\t<Image src={img} alt="A cat">\n\t\tCaption **bold**\n\t</Image>\n</Panorama>';
const CAPTIONED_CAROUSEL =
	'<Carousel>\n\t<Image src={img} alt="A cat">\n\t\tCaption **bold**\n\t</Image>\n</Carousel>';
const LONG =
	'<Image\n\tsrc={img}\n\talt="A long description of a cat"\n>\n\tCaption\n</Image>';
const LONG_CAROUSEL =
	'<Carousel>\n\t<Image\n\t\tsrc={img}\n\t\talt="A long description of a cat"\n\t>\n\t\tCaption\n\t</Image>\n</Carousel>';
const LONG_PANORAMA = LONG_CAROUSEL.replaceAll("Carousel", "Panorama");
const PAIR =
	'<Carousel>\n\t<Image src={img} alt="A" />\n\t<Image src={img} alt="B" />\n</Carousel>';

describe("image, panorama and carousel convert into each other", () => {
	const cases: [string, ImageForm, string][] = [
		[IMAGE, "panorama", PANORAMA],
		[IMAGE, "carousel", CAROUSEL],
		[PANORAMA, "image", IMAGE],
		[PANORAMA, "carousel", CAROUSEL],
		[CAROUSEL, "image", IMAGE],
		[CAROUSEL, "panorama", PANORAMA],
		[CAPTIONED, "panorama", CAPTIONED_PANORAMA],
		[CAPTIONED, "carousel", CAPTIONED_CAROUSEL],
		[CAPTIONED_PANORAMA, "image", CAPTIONED],
		[CAPTIONED_CAROUSEL, "panorama", CAPTIONED_PANORAMA],
		[CAPTIONED_CAROUSEL, "image", CAPTIONED],
		[LONG, "carousel", LONG_CAROUSEL],
		[LONG, "panorama", LONG_PANORAMA],
		[LONG_CAROUSEL, "image", LONG],
		[LONG_PANORAMA, "image", LONG],
		[LONG_CAROUSEL, "panorama", LONG_PANORAMA],
	];
	for (const [from, form, expected] of cases)
		test(`${from.split(/[\s>]/)[0]} → ${form}`, () => {
			const result = convert(from, form);
			expect(result.ok).toBe(true);
			expect(result.file).toBe(fileOf(expected));
		});

	test("the converted image stays selected so the inspector follows it", () => {
		const { state } = convert(IMAGE, "panorama");
		const selection = state.selection as NodeSelection;
		expect(selection).toBeInstanceOf(NodeSelection);
		expect(selection.node.type.name).toBe("image");
		expect(state.doc.resolve(selection.from).parent.type.name).toBe("panorama");
	});

	test("an image inside a wrapper converts its wrapper", () => {
		const source = fileOf(PANORAMA);
		expect(convert(PANORAMA, "image", hostPos(source) + 1).file).toBe(
			fileOf(IMAGE),
		);
	});

	test("a carousel with several items refuses image and panorama with a reason", () => {
		expect(convert(PAIR, "panorama").ok).toBe(false);
		expect(convert(PAIR, "image").ok).toBe(false);
		const source = fileOf(PAIR);
		const doc = docFromBaseline(createBaseline(source));
		const host = imageHostAt(doc, hostPos(source) + 1)!;
		const reasons = imageFormEntries(host).map((entry) => entry.reason);
		expect(reasons[0]).toContain("2 items");
		expect(reasons[1]).toContain("2 items");
		expect(reasons[2]).toBeNull();
	});

	test("a carousel holding one video offers the video forms, not image or panorama", () => {
		const video = "<Carousel>\n\t<Video src={img} />\n</Carousel>";
		expect(convert(video, "image").ok).toBe(false);
		expect(convert(video, "panorama").ok).toBe(false);
		const source = fileOf(video);
		const doc = docFromBaseline(createBaseline(source));
		const host = imageHostAt(doc, hostPos(source))!;
		expect(imageFormEntries(host).map((entry) => entry.key)).toEqual([
			"video",
			"carousel",
			"gallery",
		]);
	});

	test("converting to the current form does nothing", () => {
		expect(convert(PANORAMA, "panorama").ok).toBe(false);
	});
});
