import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import type { EditorView } from "prosemirror-view";
import {
	captionFromSettings,
	offersCaption,
} from "../src/ui/inspector/image-caption";
import { carouselItemGuard } from "../src/plugins/carousel-item-guard";
import { body, load } from "./carousel-fixture";

const IN_TEXT = '<Image src={one} alt="In the text" />';
const SIDE = '<Image src={one} alt="Beside" side="right" />';

const SOURCE = [
	"Before.",
	"",
	IN_TEXT,
	"",
	SIDE,
	"",
	"Beside the picture.",
	"",
	'<Image src={one} alt="Captioned" side="left">',
	"\tKept",
	"</Image>",
	"",
	"<Carousel>",
	'\t<Image src={one} alt="Item" />',
	'\t<Image src={one} alt="Other" />',
	"</Carousel>",
	"",
	"<Gallery>",
	'\t<Image src={one} alt="Cell" />',
	'\t<Image src={one} alt="Other cell" />',
	"</Gallery>",
	"",
	"After.",
	"",
].join("\n");

const opened = () => {
	const { baseline, state } = load(SOURCE);
	return {
		baseline,
		state: EditorState.create({
			doc: state.doc,
			plugins: [history(), carouselItemGuard()],
		}),
	};
};

const images = (state: EditorState) => {
	const found: number[] = [];
	state.doc.descendants((node, pos) => {
		if (node.type.name === "image") found.push(pos);
		return true;
	});
	return found;
};

const host = (start: EditorState, pos: number) => {
	let closed = 0;
	let focused = 0;
	const view = {
		state: start.apply(
			start.tr.setSelection(NodeSelection.create(start.doc, pos)),
		),
		dispatch(tr: EditorState["tr"]) {
			view.state = view.state.apply(tr);
		},
		focus: () => (focused += 1),
	};
	const run = () =>
		captionFromSettings(view as unknown as EditorView, pos, () => {
			closed += 1;
		});
	return { view, run, closes: () => closed, focuses: () => focused };
};

describe("Add caption in the settings of a standalone image", () => {
	test("it shows for captionless images in the text and beside it", () => {
		const { state } = opened();
		const [inText, side, captioned, item, , cell] = images(state);
		expect(offersCaption(state.doc, inText!)).toBe(true);
		expect(offersCaption(state.doc, side!)).toBe(true);
		expect(offersCaption(state.doc, captioned!)).toBe(false);
		expect(offersCaption(state.doc, item!)).toBe(false);
		expect(offersCaption(state.doc, cell!)).toBe(false);
	});

	for (const [name, index, written] of [
		["in the text", 0, '<Image src={one} alt="In the text">\n\tSaid\n</Image>'],
		[
			"beside the text",
			1,
			'<Image src={one} alt="Beside" side="right">\n\tSaid\n</Image>',
		],
	] as const)
		test(`it closes the settings and puts the caret on the caption line of an image ${name}`, () => {
			const { baseline, state } = opened();
			const pos = images(state)[index]!;
			const { view, run, closes, focuses } = host(state, pos);
			expect(run()).toBe(true);
			expect(closes()).toBe(1);
			expect(focuses()).toBe(1);
			const { $from } = view.state.selection;
			expect($from.parent.type.name).toBe("paragraph");
			expect($from.parent.content.size).toBe(0);
			expect($from.node(-1)).toBe(view.state.doc.nodeAt(pos)!);
			expect(body(view.state, baseline)).toBe(SOURCE);
			view.dispatch(view.state.tr.insertText("Said"));
			const source = SOURCE.replace(index ? SIDE : IN_TEXT, written);
			expect(body(view.state, baseline)).toBe(source);
			undo(view.state, view.dispatch);
			expect(body(view.state, baseline)).toBe(SOURCE);
		});

	test("a captioned image is left alone and the settings stay open", () => {
		const { state } = opened();
		const { view, run, closes } = host(state, images(state)[2]!);
		const before = view.state;
		expect(run()).toBe(false);
		expect(closes()).toBe(0);
		expect(view.state).toBe(before);
	});
});
