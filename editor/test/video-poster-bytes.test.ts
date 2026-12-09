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
import { albumAt, moveItemOut } from "../src/media/carousel";
import { dropItemsBetween } from "../src/media/item-transfer";
import { byName, byText, find, run } from "./doc-fixture";

const HEAD = '---\ntitle: "Posters"\n---\n\n';
const importsOf = (hash: string, name: string) =>
	[
		`import ${name} from "./${hash}.webm";`,
		`import ${name}2 from "./${hash}-hvc1.mp4";`,
		`import ${name}Poster from "./${hash}-poster.avif";`,
	].join("\n");
const videoOf = (name: string, alt: string) =>
	`<Video src={${name}} srcHvc1={${name}2} poster={${name}Poster} alt="${alt}" />`;

const ONE = importsOf("b661752a21a53afe", "videob661752");
const TWO = importsOf("2a64066118d28a53", "video2a64066");
const FIRST = videoOf("videob661752", "A pharmacy sign");
const SECOND = videoOf("video2a64066", "A thermometer");
const SOURCE = `${HEAD}Intro.\n\n${ONE}\n\n${FIRST}\n\nMiddle.\n\nOutro.\n`;

const open = (source: string) => {
	const baseline = createBaseline(source);
	return {
		baseline,
		state: EditorState.create({ doc: docFromBaseline(baseline) }),
	};
};

const converted = (source: string, from: string, to: ImageForm) => {
	const { baseline, state } = open(source);
	const next = run(state, convertImageForm(find(state.doc, byName(from)), to));
	return serializeDoc(next.doc, baseline);
};

const tabbed = (text: string) => text.replace(/^/gm, "\t");

describe("a video's poster survives every form change", () => {
	for (const [form, tag] of [
		["carousel", "Carousel"],
		["gallery", "Gallery"],
	] as const)
		test(`wrapping it in a ${form} keeps the poster and its import`, () => {
			const wrapped = SOURCE.replace(
				FIRST,
				`<${tag}>\n${tabbed(FIRST)}\n</${tag}>`,
			);
			expect(converted(SOURCE, "video", form)).toBe(wrapped);
			expect(converted(wrapped, form, "video")).toBe(SOURCE);
		});
});

describe("the poster import follows its video like the other imports", () => {
	test("moving the video below keeps all three imports, in order", () => {
		const { baseline, state } = open(SOURCE);
		const at = find(state.doc, byName("video"));
		const video = state.doc.nodeAt(at)!;
		const outro = find(state.doc, byText("paragraph", "Outro."));
		const end = outro + state.doc.nodeAt(outro)!.nodeSize;
		const tr = state.tr.insert(end, video).delete(at, at + video.nodeSize);
		expect(serializeDoc(tr.doc, baseline)).toBe(
			`${HEAD}Intro.\n\nMiddle.\n\nOutro.\n\n${ONE}\n\n${FIRST}\n`,
		);
	});

	test("deleting the video drops its poster import with the other two", () => {
		const { baseline, state } = open(SOURCE);
		const at = find(state.doc, byName("video"));
		const tr = state.tr.delete(at, at + state.doc.nodeAt(at)!.nodeSize);
		expect(serializeDoc(tr.doc, baseline)).toBe(
			`${HEAD}Intro.\n\nMiddle.\n\nOutro.\n`,
		);
	});

	const ALBUM = `${HEAD}${ONE}\n${TWO}\n\n<Carousel>\n\t${FIRST}\n\t${SECOND}\n</Carousel>\n\nOutro.\n`;
	const KEPT = `${HEAD}${ONE}\n${TWO}\n\n<Carousel>\n\t${FIRST}\n</Carousel>\n\n`;

	test("dragging a video out of a carousel keeps its poster", () => {
		const { baseline, state } = open(ALBUM);
		const album = albumAt(state.doc, find(state.doc, byName("carousel")))!;
		const tr = dropItemsBetween(
			state,
			{ album, indices: [1] },
			{ kind: "sibling", parent: null, index: state.doc.childCount },
		)!;
		expect(serializeDoc(tr.doc, baseline)).toBe(
			`${KEPT}Outro.\n\n<Carousel>\n\t${SECOND}\n</Carousel>\n`,
		);
	});

	test("Move out of the carousel keeps its poster", () => {
		const { baseline, state } = open(ALBUM);
		const album = albumAt(state.doc, find(state.doc, byName("carousel")))!;
		const tr = moveItemOut(state, album, 1)!;
		expect(serializeDoc(tr.doc, baseline)).toBe(`${KEPT}${SECOND}\n\nOutro.\n`);
	});
});
