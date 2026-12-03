import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { history, undo, undoDepth } from "prosemirror-history";
import type { Node as PmNode } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
	type Baseline,
} from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import {
	convertImageForm,
	type ImageForm,
} from "../src/chrome/image-conversions";
import { byName, find, run } from "./doc-fixture";

const save = (doc: PmNode, baseline: Baseline) => {
	const saved = serializeLineage(
		{ doc, frontmatter: null, declarations: baseline.declarations },
		baseline,
	);
	return createBaseline(saved.source, saved.lineage);
};

const converted = (source: string, from: string, to: ImageForm) => {
	const baseline = createBaseline(source);
	const doc = docFromBaseline(baseline);
	const state = EditorState.create({ doc, plugins: [history()] });
	const next = run(state, convertImageForm(find(doc, byName(from)), to));
	return { baseline, state: next, file: serializeDoc(next.doc, baseline) };
};

const tabbed = (text: string) => text.replace(/^/gm, "\t");

const wrapped = (source: string, video: string, tag: string) =>
	source.replace(video, `<${tag}>\n${tabbed(video)}\n</${tag}>`);

const IMPORTS =
	'import clip from "./clip.webm";\nimport clipHvc1 from "./clip-hvc1.mp4";\n\n';

const LONG = [
	"<Video",
	"\tsrc={clip}",
	"\tsrcHvc1={clipHvc1}",
	"\talt='A \"long\" description of a cat'",
	"\tautoplay",
	"/>",
].join("\n");

const CAPTIONED = [
	'<Video src={clip} srcHvc1={clipHvc1} alt="A cat">',
	"\tThe *wicked* costume[^note]",
	"</Video>",
].join("\n");

const LONG_CAPTIONED = [
	"<Video",
	"\tsrc={clip}",
	"\tsrcHvc1={clipHvc1}",
	'\talt="A cat"',
	">",
	"\tCaption **bold**",
	"</Video>",
].join("\n");

const fileWith = (video: string) =>
	`${IMPORTS}Intro.\n\n${video}\n\nOutro.\n\n[^note]: The note.\n`;

const VIDEOS: [string, string][] = [
	["attributes over several lines", LONG],
	["a caption with a footnote", CAPTIONED],
	["several lines and a caption", LONG_CAPTIONED],
];

describe("a video keeps its bytes inside an album", () => {
	for (const [name, video] of VIDEOS)
		for (const [form, tag] of [
			["carousel", "Carousel"],
			["gallery", "Gallery"],
		] as const) {
			const source = fileWith(video);
			const inside = wrapped(source, video, tag);

			test(`${name}: video → ${form}`, () => {
				expect(converted(source, "video", form).file).toBe(inside);
			});

			test(`${name}: ${form} → video`, () => {
				expect(converted(inside, form, "video").file).toBe(source);
			});

			test(`${name}: one ⌘Z after ${form} restores the bytes`, () => {
				const { baseline, state } = converted(source, "video", form);
				expect(undoDepth(state)).toBe(1);
				const after = save(state.doc, baseline);
				expect(serializeDoc(run(state, undo).doc, baseline)).toBe(source);
				expect(serializeDoc(run(state, undo).doc, after)).toBe(source);
			});

			test(`${name}: one ⌘Z after unwrapping a ${form} restores it`, () => {
				const { baseline, state } = converted(inside, form, "video");
				const after = save(state.doc, baseline);
				expect(serializeDoc(run(state, undo).doc, after)).toBe(inside);
			});
		}
});

describe("only the converted block's lines change", () => {
	const SPACED = [
		IMPORTS,
		"Intro  with  odd  spacing.\n\n",
		'import later from "./later.webm";\n\n',
		"<Gallery>\n\t<Video src={clip} />\n</Gallery>\n\n",
		"<Video  src={later}  />\n\n",
		"* a list\n* kept as is\n",
	].join("");

	test("an import for a later block stays above the album's spot", () => {
		const file = converted(SPACED, "gallery", "video").file;
		expect(file).toBe(
			SPACED.replace(
				"<Gallery>\n\t<Video src={clip} />\n</Gallery>",
				"<Video src={clip} />",
			),
		);
	});

	test("and back again", () => {
		const unwrapped = converted(SPACED, "gallery", "video").file;
		expect(converted(unwrapped, "video", "carousel").file).toBe(
			SPACED.replaceAll("Gallery", "Carousel"),
		);
	});
});
