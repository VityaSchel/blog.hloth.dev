import { describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import { closeHistory, history, undo, undoDepth } from "prosemirror-history";
import { placeCarousel, placeUpload } from "../src/media/place";
import { chainAppend } from "../src/media/upload-history";
import { carouselAt, carouselEnd } from "../src/media/carousel";
import { settleBatch } from "../src/media/batch-outcome";
import { BAD, IMG } from "./upload-batch-fixture";
import { THREE, body, carouselPos, load } from "./carousel-fixture";

const PROSE = "A paragraph.\n\n";

const tracked = (source: string) => {
	const { state, baseline } = load(source);
	return { state: state.reconfigure({ plugins: [history()] }), baseline };
};

const upload = (name: string) => ({
	files: [`${name}.avif`],
	identifiers: [name],
});

const append = (
	state: EditorState,
	name: string,
	chain: EditorState | null,
) => {
	const end = carouselEnd(carouselAt(state.doc, carouselPos(state))!);
	const tr = placeUpload(state, end, upload(name), null);
	return state.apply(chainAppend(tr, chain?.doc ?? null));
};

const undone = (state: EditorState) => {
	let result = state;
	undo(state, (tr) => (result = state.apply(tr)));
	return result;
};

const typeInto = (state: EditorState) => {
	const tr = state.tr.setSelection(TextSelection.create(state.doc, 3));
	return state.apply(tr.insertText("x"));
};

const items = (state: EditorState) =>
	carouselAt(state.doc, carouselPos(state))!.node.childCount;

describe("upload history steps", () => {
	test("appends from one pick fold into one history event", () => {
		const { state, baseline } = tracked(PROSE + THREE);
		const first = append(state, "imga", null);
		const second = append(first, "imgb", first);
		const third = append(second, "imgc", second);
		expect(items(third)).toBe(6);
		expect(undoDepth(third)).toBe(1);
		expect(body(undone(third), baseline)).toBe(PROSE + THREE);
	});

	test("an edit between appends starts a new history step", () => {
		const { state } = tracked(PROSE + THREE);
		const first = append(state, "imga", null);
		const edited = typeInto(first);
		const second = append(edited, "imgb", first);
		expect(undoDepth(second)).toBe(3);
		const back = undone(second);
		expect(items(back)).toBe(4);
		expect(back.doc.textContent).toContain("x");
		expect(items(undone(undone(back)))).toBe(3);
	});

	test("a settled gap batch inserts in one history step", () => {
		const { state, baseline } = tracked(PROSE);
		expect(settleBatch("gap", [IMG, BAD, { status: "pending" }])).toBeNull();
		const outcome = settleBatch("gap", [IMG, BAD, IMG])!;
		expect(outcome.insert).toEqual({
			block: "carousel",
			items: [0, 2],
			placement: "insert",
		});
		const results = outcome.insert!.items.map((index) => upload(`img${index}`));
		const at = state.doc.content.size;
		const { tr, end } = placeCarousel(state, at, results);
		const placed = state.apply(closeHistory(tr));
		expect(end).toBe(placed.doc.content.size);
		expect(undoDepth(placed)).toBe(1);
		expect(body(placed, baseline)).toMatch(
			/^A paragraph\.\n\n<Carousel>\n\t<Image src=\{img0\} alt="" \/>\n+\t<Image src=\{img2\} alt="" \/>\n<\/Carousel>\n+$/,
		);
		expect(body(undone(placed), baseline)).toBe(PROSE);
	});
});
