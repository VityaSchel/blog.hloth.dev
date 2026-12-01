import "./dom";
import { describe, expect, test } from "bun:test";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { closeHistory, history, redo, undo } from "prosemirror-history";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import {
	convertImageForm,
	type AlbumForm,
} from "../src/chrome/image-conversions";
import {
	addPlaceholder,
	placeholderPosition,
	uploads,
} from "../src/plugins/upload";
import { placeUpload } from "../src/media/place";
import { albumAt, albumEnd } from "../src/media/carousel";
import { byName, find } from "./doc-fixture";

const TAGS = { carousel: "Carousel", gallery: "Gallery" };

const post = (form: AlbumForm, items: string[]) =>
	[
		'import one from "./one.avif";',
		"",
		"Before.",
		"",
		`<${TAGS[form]}>`,
		...items.map((item) => `\t${item}`),
		`</${TAGS[form]}>`,
		"",
		"After.",
		"",
	].join("\n");

const ITEMS = ['<Image src={one} alt="a" />', '<Image src={one} alt="b" />'];
const FRESH = '<Image src={fresh} alt="" />';

const open = (form: AlbumForm) => {
	const baseline = createBaseline(post(form, ITEMS));
	const view = new EditorView(document.createElement("div"), {
		state: EditorState.create({
			doc: docFromBaseline(baseline),
			plugins: [history(), uploads()],
		}),
	});
	const album = () =>
		albumAt(view.state.doc, find(view.state.doc, byName("image")))!;
	const run = (command: typeof undo) => command(view.state, view.dispatch);
	const convert = (to: AlbumForm) =>
		convertImageForm(album().pos, to)(view.state, view.dispatch);
	const landed = (id: number) => {
		const at = placeholderPosition(view.state, id)!;
		const tr = placeUpload(view.state, at, {
			files: ["fresh.avif"],
			identifiers: ["fresh"],
		});
		return serializeDoc(tr.doc, baseline);
	};
	return { view, album, run, convert, landed };
};

describe.each([
	["gallery", "carousel"],
	["carousel", "gallery"],
] as const)("a %s switched to a %s during an upload", (from, to) => {
	test("keeps the card inside, and the upload lands at its end", () => {
		const { view, album, convert, landed } = open(from);
		const id = addPlaceholder(view, albumEnd(album()), "new.png")!;
		convert(to);
		expect(placeholderPosition(view.state, id)).toBe(albumEnd(album()));
		expect(landed(id)).toBe(post(to, [...ITEMS, FRESH]));
		view.destroy();
	});

	test("keeps a card between two items where it was", () => {
		const { view, album, convert, landed } = open(from);
		const between = album().pos + 1 + album().node.firstChild!.nodeSize;
		const id = addPlaceholder(view, between, "new.png")!;
		convert(to);
		expect(landed(id)).toBe(post(to, [ITEMS[0]!, FRESH, ITEMS[1]!]));
		view.destroy();
	});

	test("⌘Z and ⇧⌘Z of the switch keep the card inside too", () => {
		const { view, album, run, convert, landed } = open(from);
		const id = addPlaceholder(view, albumEnd(album()), "new.png")!;
		convert(to);
		run(undo);
		expect(landed(id)).toBe(post(from, [...ITEMS, FRESH]));
		run(redo);
		expect(landed(id)).toBe(post(to, [...ITEMS, FRESH]));
		view.destroy();
	});

	test.each([
		["on its own", to],
		["together with the switch", from],
	])("a removal undone %s leaves the card at the end", (_, form) => {
		const { view, album, run, convert, landed } = open(from);
		const id = addPlaceholder(view, albumEnd(album()), "new.png")!;
		convert(to);
		const last = albumEnd(album());
		const start = last - album().node.lastChild!.nodeSize;
		const tr = view.state.tr.delete(start, last);
		view.dispatch(form === to ? closeHistory(tr) : tr);
		run(undo);
		expect(landed(id)).toBe(post(form, [...ITEMS, FRESH]));
		view.destroy();
	});

	test("a card outside the album stays outside", () => {
		const { view, album, convert, landed } = open(from);
		const after = albumEnd(album()) + 1;
		const id = addPlaceholder(view, after, "new.png")!;
		convert(to);
		expect(landed(id)).toBe(
			post(to, ITEMS).replace("After.", `${FRESH}\n\nAfter.`),
		);
		view.destroy();
	});
});
