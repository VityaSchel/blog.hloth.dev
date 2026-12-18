import { describe, expect, test } from "bun:test";
import { closeHistory, history, undo } from "prosemirror-history";
import { EditorState } from "prosemirror-state";
import type { GalleryLayoutName } from "blog.hloth.dev-shared/src/gallery-layouts";
import { convertImageForm } from "../src/chrome/image-conversions";
import { withLayout } from "../src/chrome/gallery-layout";
import { jsxAttributes } from "../src/mdx-doc/attributes";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { byName, find, loaded, run } from "./doc-fixture";

const ITEMS = [
	'\t<Image src={a} alt="One" />',
	'\t<Image src={b} alt="Two" />',
	'\t<Image src={c} alt="Three" />',
].join("\n");

const fileOf = (opening: string, items = ITEMS, closing = "</Gallery>") =>
	`import a from "./a.avif";\nimport b from "./b.avif";\nimport c from "./c.avif";\n\nIntro\n\n${opening}\n${items}\n${closing}\n\nOutro\n`;

const INLINE = '<Gallery caption="Three pictures">';
const MULTI =
	'<Gallery\n\tcaption={"First line\\nSecond line"}\n\tlayout="featured"\n>';

const start = (source: string, album = "gallery") => {
	const { baseline, doc } = loaded(source);
	const state = EditorState.create({ doc, plugins: [history()] });
	return { baseline, state, pos: find(doc, byName(album)) };
};

const layout =
	(pos: number, name: GalleryLayoutName) =>
	(state: EditorState, dispatch?: (tr: EditorState["tr"]) => void) => {
		const node = state.doc.nodeAt(pos)!;
		dispatch?.(
			closeHistory(state.tr).setNodeMarkup(pos, undefined, {
				...node.attrs,
				attributes: withLayout(jsxAttributes(node), name),
			}),
		);
		return true;
	};

describe("Layout writes bytes", () => {
	test("Featured, Columns and back to Rows on an inline tag, one ⌘Z each", () => {
		const { baseline, state, pos } = start(fileOf(INLINE));
		const file = (next: EditorState) => serializeDoc(next.doc, baseline);
		const featured = run(state, layout(pos, "featured"));
		expect(file(featured)).toBe(
			fileOf('<Gallery caption="Three pictures" layout="featured">'),
		);
		const columns = run(featured, layout(pos, "columns"));
		expect(file(columns)).toBe(
			fileOf('<Gallery caption="Three pictures" layout="columns">'),
		);
		const rows = run(columns, layout(pos, "rows"));
		expect(file(rows)).toBe(fileOf(INLINE));
		expect(file(run(rows, undo))).toBe(file(columns));
		expect(file(run(columns, undo))).toBe(file(featured));
		expect(file(run(featured, undo))).toBe(fileOf(INLINE));
	});

	test("a bare tag gains the attribute after its name", () => {
		const { baseline, state, pos } = start(fileOf("<Gallery>"));
		const next = run(state, layout(pos, "columns"));
		expect(serializeDoc(next.doc, baseline)).toBe(
			fileOf('<Gallery layout="columns">'),
		);
	});

	test("a multi-line tag gets its own tab-indented line", () => {
		const opening = '<Gallery\n\tcaption={"First line\\nSecond line"}\n>';
		const { baseline, state, pos } = start(fileOf(opening));
		const featured = run(state, layout(pos, "featured"));
		expect(serializeDoc(featured.doc, baseline)).toBe(fileOf(MULTI));
		const rows = run(featured, layout(pos, "rows"));
		expect(serializeDoc(rows.doc, baseline)).toBe(fileOf(opening));
	});

	test("the author's own layout line is replaced in place and removed whole", () => {
		const { baseline, state, pos } = start(fileOf(MULTI));
		const columns = run(state, layout(pos, "columns"));
		expect(serializeDoc(columns.doc, baseline)).toBe(
			fileOf(MULTI.replace("featured", "columns")),
		);
		const rows = run(columns, layout(pos, "rows"));
		expect(serializeDoc(rows.doc, baseline)).toBe(
			fileOf('<Gallery\n\tcaption={"First line\\nSecond line"}\n>'),
		);
		const back = run(rows, layout(pos, "featured"));
		expect(serializeDoc(back.doc, baseline)).toBe(fileOf(MULTI));
	});

	test("Rows then Featured on the mold post's caption form gives its bytes back", () => {
		const opening = '<Gallery caption="go, kitty, go! :3" layout="featured">';
		const { baseline, state, pos } = start(fileOf(opening));
		const rows = run(state, layout(pos, "rows"));
		expect(serializeDoc(rows.doc, baseline)).toBe(
			fileOf('<Gallery caption="go, kitty, go! :3">'),
		);
		expect(serializeDoc(run(rows, layout(pos, "featured")).doc, baseline)).toBe(
			fileOf(opening),
		);
	});
});

describe("Display as and Turn into drop the layout", () => {
	const CAROUSEL = (opening: string) =>
		fileOf(opening.replace("<Gallery", "<Carousel"), ITEMS, "</Carousel>");

	test.each([
		['<Gallery layout="featured">', "<Carousel>"],
		[
			'<Gallery caption="Three pictures" layout="columns">',
			'<Carousel caption="Three pictures">',
		],
		[MULTI, '<Carousel\n\tcaption={"First line\\nSecond line"}\n>'],
	])("%s becomes %s; ⌘Z restores it", (opening, carousel) => {
		const { baseline, state, pos } = start(fileOf(opening));
		const switched = run(state, convertImageForm(pos, "carousel"));
		expect(serializeDoc(switched.doc, baseline)).toBe(
			fileOf(carousel, ITEMS, "</Carousel>"),
		);
		expect(serializeDoc(run(switched, undo).doc, baseline)).toBe(
			fileOf(opening),
		);
	});

	test("Carousel → Gallery writes no layout, so the gallery is Rows", () => {
		const { baseline, state, pos } = start(
			CAROUSEL('<Gallery caption="x">'),
			"carousel",
		);
		const switched = run(state, convertImageForm(pos, "gallery"));
		expect(serializeDoc(switched.doc, baseline)).toBe(
			fileOf('<Gallery caption="x">'),
		);
	});

	test("a one-picture gallery turned into a regular image leaves the layout with the wrapper", () => {
		const one = '\t<Image src={a} alt="One" />';
		const source = fileOf('<Gallery layout="featured">', one);
		const { baseline, state, pos } = start(source);
		const image = run(state, convertImageForm(pos, "image"));
		expect(serializeDoc(image.doc, baseline)).toBe(
			`import a from "./a.avif";\nimport b from "./b.avif";\nimport c from "./c.avif";\n\nIntro\n\n<Image src={a} alt="One" />\n\nOutro\n`,
		);
		expect(serializeDoc(run(image, undo).doc, baseline)).toBe(source);
	});

	test("a one-picture gallery turned into a panorama leaves the layout with the gallery tag", () => {
		const one = '\t<Image src={a} alt="One" />';
		const source = fileOf('<Gallery layout="featured">', one);
		const { baseline, state, pos } = start(source);
		const panorama = run(state, convertImageForm(pos, "panorama"));
		expect(serializeDoc(panorama.doc, baseline)).toBe(
			fileOf("<Panorama>", one, "</Panorama>"),
		);
		expect(serializeDoc(run(panorama, undo).doc, baseline)).toBe(source);
	});
});
