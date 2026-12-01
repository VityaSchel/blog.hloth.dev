import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection } from "prosemirror-state";
import { history, undo, undoDepth } from "prosemirror-history";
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
	`import img from "./a.png";\n\nIntro\n\n${body}\n\nOutro\n`;

const ALBUM = 1;

const open = (body: string) => {
	const baseline = createBaseline(fileOf(body));
	const doc = docFromBaseline(baseline);
	const state = EditorState.create({ doc, plugins: [history()] });
	const pos = doc.child(0).nodeSize;
	const file = (next: EditorState) => serializeDoc(next.doc, baseline);
	return { state, pos, file };
};

const convert = (body: string, form: ImageForm, inside = 0) => {
	const { state, pos, file } = open(body);
	const { handled, state: next } = attempt(
		state,
		convertImageForm(pos + inside, form),
	);
	return { handled, pos, state: next, file: file(next), fileOf: file };
};

const reasons = (body: string) => {
	const { state, pos } = open(body);
	const host = imageHostAt(state.doc, pos)!;
	return Object.fromEntries(
		imageFormEntries(host).map(({ key, reason }) => [key, reason]),
	);
};

const IMAGE = '<Image src={img} alt="A cat" />';
const carousel = (...items: string[]) =>
	`<Carousel>\n${items.map((item) => `\t${item}`).join("\n")}\n</Carousel>`;
const gallery = (...items: string[]) =>
	carousel(...items).replaceAll("Carousel", "Gallery");
const CAT = '<Image src={img} alt="A cat" />';
const DOG = '<Image src={img} alt="A dog" />';
const CLIP = "<Video src={img} />";
const CAPTIONED =
	'<Image src={img} alt="A cat">\n\t\tCaption **bold**\n\t</Image>';
const LONG =
	'<Image\n\t\tsrc={img}\n\t\talt="A long description of a cat"\n\t/>';

describe("a carousel and a gallery change only their tag", () => {
	const items: [string, string[]][] = [
		["two images", [CAT, DOG]],
		["an image and a video", [CAT, CLIP]],
		["an item with a caption", [CAPTIONED, DOG]],
		["an item written over several lines", [LONG, DOG]],
		["one item", [CAT]],
		["a blank item", ['<Image alt="" />', DOG]],
	];
	test.each(items)("%s", (_name, list) => {
		const there = convert(carousel(...list), "gallery");
		expect(there.handled).toBe(true);
		expect(there.file).toBe(fileOf(gallery(...list)));
		there.state.doc.check();
		const back = convert(gallery(...list), "carousel");
		expect(back.file).toBe(fileOf(carousel(...list)));
	});

	test("imports above it for a later block stay above it", () => {
		const next = 'import later from "./b.png";';
		const body = (album: string) =>
			`${next}\n\n${album}\n\n<Image src={later} alt="Later" />`;
		const there = convert(body(carousel(CAT, DOG)), "gallery");
		expect(there.file).toBe(fileOf(body(gallery(CAT, DOG))));
		const back = convert(body(gallery(CAT, DOG)), "carousel");
		expect(back.file).toBe(fileOf(body(carousel(CAT, DOG))));
	});

	test("the album caption goes with it both ways", () => {
		const captioned = gallery(CAT, DOG).replace(
			"<Gallery>",
			'<Gallery caption="Two pets">',
		);
		const asCarousel = captioned.replaceAll("Gallery", "Carousel");
		expect(convert(captioned, "carousel").file).toBe(fileOf(asCarousel));
		expect(convert(asCarousel, "gallery").file).toBe(fileOf(captioned));
	});

	test("the switch is one undo step back to the exact bytes", () => {
		const captioned = gallery(CAPTIONED, DOG).replace(
			"<Gallery>",
			'<Gallery caption="Two pets">',
		);
		const done = convert(captioned, "carousel");
		expect(undoDepth(done.state)).toBe(1);
		let undone = done.state;
		undo(done.state, (tr) => (undone = done.state.apply(tr)));
		expect(done.fileOf(undone)).toBe(fileOf(captioned));
	});

	test("two quick switches are two undo steps", () => {
		const { pos, state } = convert(gallery(CAT, DOG), "carousel");
		const back = attempt(state, convertImageForm(pos, "gallery"));
		expect(undoDepth(back.state)).toBe(2);
	});

	test("the album stays selected, so its settings stay open", () => {
		const { state } = convert(carousel(CAT, DOG), "gallery");
		expect((state.selection as NodeSelection).node.type.name).toBe("gallery");
	});

	test("a switch asked from inside an item switches its album", () => {
		expect(convert(carousel(CAT, DOG), "gallery", ALBUM).file).toBe(
			fileOf(gallery(CAT, DOG)),
		);
	});
});

describe("an image becomes a gallery the way it becomes a carousel", () => {
	const PANORAMA = carousel(CAT).replaceAll("Carousel", "Panorama");
	const cases: [string, string, ImageForm, string][] = [
		["image to gallery", IMAGE, "gallery", gallery(CAT)],
		["panorama to gallery", PANORAMA, "gallery", gallery(CAT)],
		["gallery to image", gallery(CAT), "image", IMAGE],
		["gallery to panorama", gallery(CAT), "panorama", PANORAMA],
	];
	test.each(cases)("%s", (_name, from, form, to) => {
		expect(convert(from, form).file).toBe(fileOf(to));
	});

	test("every form is offered to a single image", () => {
		expect(reasons(IMAGE)).toEqual({
			image: null,
			panorama: null,
			carousel: null,
			gallery: null,
		});
	});

	test("a gallery with several items refuses the single-image forms", () => {
		expect(reasons(gallery(CAT, DOG))).toEqual({
			image: "A regular image holds one image; this gallery has 2 items",
			panorama: "A panorama holds one image; this gallery has 2 items",
			carousel: null,
			gallery: null,
		});
		expect(convert(gallery(CAT, DOG), "image").handled).toBe(false);
	});
});

describe("the Display as switch", () => {
	const at = (body: string, inside = 0) => {
		const { state, pos } = open(body);
		return albumSwitch(state.doc, pos + inside);
	};

	test("offers Carousel and Gallery on both, with the current one pressed", () => {
		for (const [body, form] of [
			[carousel(CAT, DOG), "carousel"],
			[gallery(CAT, CLIP), "gallery"],
		] as const) {
			expect(at(body)?.form).toBe(form);
			expect(at(body)?.entries).toEqual([
				{ key: "carousel", label: "Carousel" },
				{ key: "gallery", label: "Gallery" },
			]);
		}
	});

	test("a caption needs no warning, both albums keep it", () => {
		const captioned = gallery(CAT).replace(
			"<Gallery>",
			'<Gallery caption="A pet">',
		);
		expect(at(captioned)?.note).toBe("Every item at once, in a grid.");
		expect(at(captioned.replaceAll("Gallery", "Carousel"))?.note).toBe(
			"A strip that scrolls sideways.",
		);
	});

	test("a lone image and a panorama have no switch", () => {
		expect(at(IMAGE)).toBeNull();
		expect(at(carousel(CAT).replaceAll("Carousel", "Panorama"))).toBeNull();
	});
});
