import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { planInsert } from "../src/chrome/insert-plan";
import { batchLabelText } from "../src/media/card";
import { placeInsert, placesTogether } from "../src/media/blank-batch";
import { placeAlbum, selectPlaced } from "../src/media/place";
import { body, load, result } from "./carousel-fixture";

const photo = (name: string) => ({ name });
const clip = { files: ["clip.webm", "clip.mp4"], identifiers: ["vid", "hvc"] };

const open = () => {
	const { baseline, state } = load("Before.\n");
	return {
		baseline,
		state: EditorState.create({ doc: state.doc, plugins: [history()] }),
	};
};

describe("files picked for a gallery", () => {
	test("are all planned for it, in natural order, even a single one", () => {
		expect(planInsert([photo("b10.jpg"), photo("b2.jpg")], "gallery")).toEqual({
			as: "gallery",
			files: [photo("b2.jpg"), photo("b10.jpg")],
		});
		expect(planInsert([photo("a.jpg")], "gallery")?.as).toBe("gallery");
	});

	test("land as one gallery of images and videos, in one undo step", () => {
		const { baseline, state } = open();
		const end = state.doc.content.size;
		const { tr } = placeAlbum(state, end, [result, clip], "gallery");
		const next = state.apply(tr);
		next.doc.check();
		expect(body(next, baseline)).toContain(
			'<Gallery>\n\t<Image src={imgabc} alt="" />\n\t<Video src={vid} srcHvc1={hvc} alt="" />\n</Gallery>',
		);
		let undone = next;
		undo(next, (back) => (undone = next.apply(back)));
		expect(body(undone, baseline)).toBe("Before.\n");
	});

	test("land as a carousel when no album is named", () => {
		const { state } = open();
		const { tr } = placeAlbum(state, state.doc.content.size, [result, result]);
		expect(tr.doc.lastChild?.type.name).toBe("carousel");
	});

	test("a lone file is placed as a gallery and selected", () => {
		const { state } = open();
		const insert = {
			block: "gallery",
			items: [0],
			placement: "insert",
		} as const;
		expect(placesTogether({ ...insert, items: [0] })).toBe(true);
		const { tr, end } = placeInsert(
			state,
			state.doc.content.size,
			{ ...insert, items: [0] },
			[result],
		);
		selectPlaced(tr, end);
		expect((tr.selection as NodeSelection).node.type.name).toBe("gallery");
	});

	test("say what they will become", () => {
		expect(batchLabelText(["image", "video"], "gallery")).toBe(
			"2 files · they'll form a gallery",
		);
		expect(batchLabelText(["image"], "gallery")).toBe(
			"1 file · will be added as a gallery",
		);
		expect(batchLabelText([], "gallery")).toBeNull();
	});
});
