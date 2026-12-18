import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection } from "prosemirror-state";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import {
	albumSwitch,
	convertImageForm,
	imageFormEntries,
	imageHostAt,
	type ImageForm,
} from "../src/chrome/image-conversions";
import { attempt } from "./doc-fixture";

const fileOf = (body: string) =>
	`import clip from "./a.webm";\nimport img from "./a.png";\n\nIntro\n\n${body}\n\nOutro\n`;

const open = (body: string) => {
	const baseline = createBaseline(fileOf(body));
	const doc = docFromBaseline(baseline);
	const pos = doc.child(0).nodeSize;
	return { baseline, state: EditorState.create({ doc }), pos };
};

const convert = (body: string, form: ImageForm, inside = 0) => {
	const { baseline, state, pos } = open(body);
	const { handled, state: next } = attempt(
		state,
		convertImageForm(pos + inside, form),
	);
	return { handled, state: next, file: serializeDoc(next.doc, baseline) };
};

type Row = { key: string; label: string; reason: string | null };

const rows = (body: string, inside = 0) => {
	const { state, pos } = open(body);
	const host = imageHostAt(state.doc, pos + inside)!;
	return imageFormEntries(host).map(({ key, label, reason }): Row => ({
		key,
		label,
		reason,
	}));
};

const wrap = (tag: string, ...items: string[]) =>
	`<${tag}>\n${items.map((item) => `\t${item}`).join("\n")}\n</${tag}>`;

const CLIP = '<Video src={clip} alt="A cat" />';
const OTHER = '<Video src={clip} alt="A dog" />';
const CAT = '<Image src={img} alt="A cat" />';

const VIDEO_ROWS = [
	{ key: "video", label: "Regular video", reason: null },
	{ key: "carousel", label: "Carousel", reason: null },
	{ key: "gallery", label: "Gallery", reason: null },
];

describe("a standalone video offers the album forms", () => {
	test("Regular video, Carousel and Gallery, and no Panorama", () => {
		expect(rows(CLIP)).toEqual(VIDEO_ROWS);
	});

	test.each([
		["carousel", "Carousel"],
		["gallery", "Gallery"],
	] as const)("video → %s wraps it", (form, tag) => {
		const result = convert(CLIP, form);
		expect(result.handled).toBe(true);
		expect(result.file).toBe(fileOf(wrap(tag, CLIP)));
		result.state.doc.check();
	});

	test("the wrapped video stays selected so its settings follow it", () => {
		const { state } = convert(CLIP, "gallery");
		const selection = state.selection as NodeSelection;
		expect(selection).toBeInstanceOf(NodeSelection);
		expect(selection.node.type.name).toBe("video");
		expect(state.doc.resolve(selection.from).parent.type.name).toBe("gallery");
	});

	test("a video never becomes a panorama or an image", () => {
		expect(convert(CLIP, "panorama").handled).toBe(false);
		expect(convert(CLIP, "image").handled).toBe(false);
		expect(convert(CLIP, "video").handled).toBe(false);
	});
});

describe("an album holding one video goes back to a regular video", () => {
	test.each(["Carousel", "Gallery"])("%s offers Regular video", (tag) => {
		const album = wrap(tag, CLIP);
		expect(rows(album)).toEqual(VIDEO_ROWS);
		expect(rows(album, 1)).toEqual(VIDEO_ROWS);
		const result = convert(album, "video");
		expect(result.handled).toBe(true);
		expect(result.file).toBe(fileOf(CLIP));
		const selection = result.state.selection as NodeSelection;
		expect(selection.node.type.name).toBe("video");
	});

	test("asked from the video inside, it unwraps its album", () => {
		expect(convert(wrap("Carousel", CLIP), "video", 1).file).toBe(fileOf(CLIP));
	});

	test("it never becomes an image or a panorama", () => {
		expect(convert(wrap("Gallery", CLIP), "image").handled).toBe(false);
		expect(convert(wrap("Gallery", CLIP), "panorama").handled).toBe(false);
	});

	test("Display as switches it between Carousel and Gallery", () => {
		const { state, pos } = open(wrap("Carousel", CLIP));
		expect(albumSwitch(state.doc, pos)?.form).toBe("carousel");
		expect(convert(wrap("Carousel", CLIP), "gallery").file).toBe(
			fileOf(wrap("Gallery", CLIP)),
		);
		expect(convert(wrap("Gallery", CLIP), "carousel").file).toBe(
			fileOf(wrap("Carousel", CLIP)),
		);
	});
});

describe("an album with several items keeps its reason", () => {
	test("two videos: Regular video says why, worded for video", () => {
		expect(rows(wrap("Gallery", CLIP, OTHER))).toEqual([
			{
				key: "video",
				label: "Regular video",
				reason: "A regular video holds one video; this gallery has 2 items",
			},
			VIDEO_ROWS[1],
			VIDEO_ROWS[2],
		]);
		expect(convert(wrap("Gallery", CLIP, OTHER), "video").handled).toBe(false);
	});

	test("an image and a video: the image rows, as before", () => {
		expect(rows(wrap("Carousel", CAT, CLIP))).toEqual([
			{
				key: "image",
				label: "Regular image",
				reason: "A regular image holds one image; this carousel has 2 items",
			},
			{
				key: "panorama",
				label: "Full-bleed (Panorama)",
				reason: "A panorama holds one image; this carousel has 2 items",
			},
			{ key: "carousel", label: "Carousel", reason: null },
			{ key: "gallery", label: "Gallery", reason: null },
		]);
		expect(convert(wrap("Carousel", CAT, CLIP), "video").handled).toBe(false);
	});
});

describe("image hosts are unchanged", () => {
	const IMAGE_ROWS = [
		{ key: "image", label: "Regular image", reason: null },
		{ key: "panorama", label: "Full-bleed (Panorama)", reason: null },
		{ key: "carousel", label: "Carousel", reason: null },
		{ key: "gallery", label: "Gallery", reason: null },
	];

	test.each([
		["a standalone image", CAT],
		["a one-image carousel", wrap("Carousel", CAT)],
		["a panorama", wrap("Panorama", CAT)],
	])("%s offers the four image forms", (_name, body) => {
		expect(rows(body)).toEqual(IMAGE_ROWS);
	});

	test("an image never becomes a regular video", () => {
		expect(convert(CAT, "video").handled).toBe(false);
		expect(convert(wrap("Gallery", CAT), "video").handled).toBe(false);
	});
});
