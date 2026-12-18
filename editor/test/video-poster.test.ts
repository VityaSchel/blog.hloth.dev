import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { createBaseline, docFromBaseline } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import { assetAttributes, placeUpload } from "../src/media/place";
import { companionsOf, withCompanions } from "../src/media/companions";
import { insertAssetAt } from "../src/insert";
import { byText, find } from "./doc-fixture";

const HEAD = '---\ntitle: "Posters"\n---\n\n';
const FILES = [
	"b661752a21a53afe.webm",
	"b661752a21a53afe-hvc1.mp4",
	"b661752a21a53afe-poster.avif",
];
const IDENTIFIERS = ["videob661752", "videob6617522", "videob661752Poster"];
const IMPORTS = [
	'import videob661752 from "./b661752a21a53afe.webm";',
	'import videob6617522 from "./b661752a21a53afe-hvc1.mp4";',
	'import videob661752Poster from "./b661752a21a53afe-poster.avif";',
];
const VIDEO =
	'<Video src={videob661752} srcHvc1={videob6617522} poster={videob661752Poster} alt="" />';

const names = (attributes: ReturnType<typeof assetAttributes>) =>
	attributes.map((attribute) => ("name" in attribute ? attribute.name : ""));

const declared = (count: number) =>
	new Map(
		IDENTIFIERS.slice(0, count).map((name, index) => [name, IMPORTS[index]]),
	);

const uploaded = (count: number) => {
	const baseline = createBaseline(`${HEAD}Intro.\n\nOutro.\n`);
	const doc = docFromBaseline(baseline);
	const at = find(doc, byText("paragraph", "Intro."));
	const state = EditorState.create({ doc });
	const result = { files: FILES, identifiers: IDENTIFIERS.slice(0, count) };
	const next = state.apply(
		placeUpload(state, at + doc.nodeAt(at)!.nodeSize, result),
	);
	return serializeLineage(
		{
			doc: next.doc,
			frontmatter: baseline.frontmatter?.raw ?? null,
			declarations: { imports: declared(count), definitions: new Map() },
		},
		baseline,
	).source;
};

describe("an uploaded video carries its poster", () => {
	test("the attributes come in the order src, srcHvc1, poster, alt", () => {
		const attributes = assetAttributes({
			files: FILES,
			identifiers: IDENTIFIERS,
		});
		expect(names(attributes)).toEqual(["src", "srcHvc1", "poster", "alt"]);
		expect(attributes[2]).toEqual({
			kind: "expression",
			name: "poster",
			value: "videob661752Poster",
		});
	});

	test("the saved bytes import the poster after the HEVC copy, as in i-am-21", () => {
		expect(uploaded(3)).toBe(
			`${HEAD}Intro.\n\n${IMPORTS.join("\n")}\n\n${VIDEO}\n\nOutro.\n`,
		);
	});

	test("an upload without a poster file inserts the video as before", () => {
		expect(
			names(
				assetAttributes({ files: FILES, identifiers: IDENTIFIERS.slice(0, 2) }),
			),
		).toEqual(["src", "srcHvc1", "alt"]);
		expect(uploaded(2)).toBe(
			`${HEAD}Intro.\n\n${IMPORTS.slice(0, 2).join("\n")}\n\n<Video src={videob661752} srcHvc1={videob6617522} alt="" />\n\nOutro.\n`,
		);
	});

	test("an image upload never gains a poster", () => {
		const image = { files: ["a.avif"], identifiers: ["imga", "x", "y"] };
		expect(names(assetAttributes(image))).toEqual(["src", "alt"]);
	});

	test("the palette's spec-driven insert fills the poster from the third identifier", () => {
		const doc = docFromBaseline(createBaseline(`${HEAD}Intro.\n`));
		let next = EditorState.create({ doc });
		insertAssetAt(
			componentSpec("Video")!,
			IDENTIFIERS,
			doc.content.size,
		)(next, (tr) => (next = next.apply(tr)));
		const video = next.doc.lastChild!;
		expect(names(video.attrs.attributes)).toEqual([
			"src",
			"srcHvc1",
			"poster",
			"alt",
		]);
	});
});

describe("replacing a video's source keeps its poster in step", () => {
	const source = componentSpec("Video")!.props[0];
	const order = componentSpec("Video")!.props.map((prop) => prop.name);
	const old = [
		{ kind: "expression", name: "src", value: "old" },
		{ kind: "expression", name: "srcHvc1", value: "old2" },
		{ kind: "string", name: "alt", value: "A clip" },
	] as const;

	test("the Video spec lists the poster after the Safari copy", () => {
		expect(order).toEqual([
			"src",
			"srcHvc1",
			"poster",
			"alt",
			"autoplay",
			"controls",
		]);
		expect(companionsOf(source, IDENTIFIERS)).toEqual([
			["srcHvc1", { kind: "expression", value: "videob6617522" }],
			["poster", { kind: "expression", value: "videob661752Poster" }],
		]);
	});

	test("a video without a poster gains one right after srcHvc1", () => {
		expect(names(withCompanions([...old], source, IDENTIFIERS, order))).toEqual(
			["src", "srcHvc1", "poster", "alt"],
		);
	});

	test("a replacement without a poster drops the old video's poster", () => {
		const withPoster = withCompanions([...old], source, IDENTIFIERS, order);
		expect(
			names(withCompanions(withPoster, source, ["n", "n2"], order)),
		).toEqual(["src", "srcHvc1", "alt"]);
	});

	test("the Safari field and the poster field change only themselves", () => {
		const [, hvc1, poster] = componentSpec("Video")!.props;
		expect(companionsOf(hvc1, IDENTIFIERS)).toEqual([]);
		expect(companionsOf(poster, IDENTIFIERS)).toEqual([]);
	});
});
