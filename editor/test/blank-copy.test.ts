import { describe, expect, test } from "bun:test";
import { componentSpecs } from "blog.hloth.dev-shared/src/component-specs";
import { componentNodeName, schema } from "../src/mdx-doc/schema";
import {
	BLANK_COPY,
	blankCopy,
	blankCopyOf,
	type BlankKind,
} from "../src/nodeviews/states";
import { dropHint } from "../src/nodeviews/blank-drop";
import { parseLink } from "../src/chrome/url-check";

const blankNode = (name: string) =>
	schema.nodes[componentNodeName(name)].create({ name, attributes: [] });

const EXPECTED: Record<string, BlankKind | null> = {
	Image: "image",
	Video: "video",
	Callout: null,
	Embed: "embed",
	RichLink: "richlink",
	Emoji: null,
	Carousel: null,
	Panorama: null,
	Attachments: "attachments",
	Gallery: null,
	Sketch: "image",
};

describe("blankCopy for every component spec", () => {
	test("the table names every spec", () => {
		expect(Object.keys(EXPECTED).sort()).toEqual(
			componentSpecs.map((spec) => spec.name).sort(),
		);
	});

	for (const spec of componentSpecs)
		test(`${spec.name} with nothing set`, () => {
			const copy = blankCopy(blankNode(spec.name));
			expect(copy?.kind ?? null).toBe(EXPECTED[spec.name]!);
		});

	test("an item takes its strip's copy", () => {
		expect(blankCopy(blankNode("Image"), "Carousel")).toMatchObject({
			kind: "carousel",
			title: "Carousel",
			description: "Drop images or videos here, or choose several at once.",
			action: "Choose files…",
			accept: "media",
			multiple: true,
		});
		expect(blankCopy(blankNode("Image"), "Panorama")).toMatchObject({
			kind: "panorama",
			action: "Choose image…",
			accept: "image",
			multiple: false,
		});
	});

	test("multiple is true for Image, Carousel and Gallery only", () => {
		const multiple = Object.entries(BLANK_COPY)
			.filter(([, copy]) => copy.multiple)
			.map(([kind]) => kind);
		expect(multiple.sort()).toEqual(["carousel", "gallery", "image"]);
	});

	test("URL kinds carry an input, a placeholder and the paste hint", () => {
		for (const kind of ["embed", "richlink"] as const)
			expect(blankCopyOf(kind)).toMatchObject({
				run: "url",
				input: "url",
				prop: "url",
				hint: "Paste a link",
			});
		expect(blankCopyOf("embed").placeholder).toBe(
			"https://youtube.com/watch?v=…",
		);
		expect(blankCopyOf("richlink").action).toBe("Add link");
	});

	test("file kinds pick into src with the Choose hint", () => {
		for (const kind of [
			"image",
			"video",
			"carousel",
			"gallery",
			"panorama",
		] as const)
			expect(blankCopyOf(kind)).toMatchObject({
				run: "pick",
				prop: "src",
				hint: "Choose",
			});
		expect(blankCopyOf("video").accept).toBe("video");
	});

	test("copy is short enough for the 320-px strip tile", () => {
		for (const copy of Object.values(BLANK_COPY)) {
			expect(copy.title.length).toBeLessThanOrEqual(16);
			expect(copy.action.length).toBeLessThanOrEqual(16);
			expect(copy.description.length).toBeLessThanOrEqual(80);
		}
	});
});

const file = (type: string) => ({ kind: "file", type });

describe("dropHint", () => {
	const image = blankCopyOf("image");
	test("counts typed images", () => {
		expect(
			dropHint(
				[file("image/jpeg"), file("image/heic"), file("image/png")],
				image,
			),
		).toEqual({
			text: "Drop to add 3 images",
			invalid: false,
		});
		expect(dropHint([file("image/avif")], image)?.text).toBe(
			"Drop to add 1 image",
		);
	});
	test("an untyped item gives the generic text", () => {
		expect(dropHint([file(""), file("image/png")], image)).toEqual({
			text: "Drop to add files",
			invalid: false,
		});
		expect(
			dropHint([{ kind: "string", type: "text/plain" }], image)?.text,
		).toBe("Drop to add files");
	});
	test("a video on an image card is refused", () => {
		expect(dropHint([file("video/mp4")], image)).toEqual({
			text: "Images only",
			invalid: true,
		});
	});
	test("a carousel takes a known mix as files", () => {
		expect(
			dropHint([file("image/png"), file("video/mp4")], blankCopyOf("carousel")),
		).toEqual({ text: "Drop to add 2 files", invalid: false });
	});
	test("URL and content cards show nothing", () => {
		expect(dropHint([file("image/png")], blankCopyOf("embed"))).toBe(null);
		expect(dropHint([file("image/png")], blankCopyOf("attachments"))).toBe(
			null,
		);
	});
});

describe("parseLink", () => {
	test("accepts full http and https links", () => {
		expect(parseLink(" https://youtu.be/dQw4w9WgXcQ ")).toBe(
			"https://youtu.be/dQw4w9WgXcQ",
		);
		expect(parseLink("http://localhost:4321/x")).toBe(
			"http://localhost:4321/x",
		);
	});
	test("refuses partial, spaced and other-scheme links", () => {
		for (const text of [
			"",
			"youtube.com",
			"https://",
			"https://foo",
			"ftp://a.bc",
			"javascript:alert(1)",
			"https://a.bc/x y",
		])
			expect(parseLink(text)).toBe(null);
	});
});
