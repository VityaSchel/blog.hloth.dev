import { describe, expect, test } from "bun:test";
import {
	EditorState,
	NodeSelection,
	type Transaction,
} from "prosemirror-state";
import { history, undo, undoDepth } from "prosemirror-history";
import { batchLabelText } from "../src/media/card";
import type { MediaKind } from "../src/media/batch-outcome";
import { dispatchPlacement, placeSelected } from "../src/media/place";
import { load, result } from "./carousel-fixture";

describe("the gap batch label", () => {
	const rows: [MediaKind[], string][] = [
		[["image", "image", "image"], "3 files · they'll form a carousel"],
		[["image", "video"], "2 files · they'll form a carousel"],
		[["image"], "1 file · will be added as an image"],
		[["video"], "1 file · will be added as a video"],
	];
	test.each(rows)("%p reads %p", (landing, text) => {
		expect(batchLabelText(landing)).toBe(text);
	});

	test("a batch with nothing left to land shows no label", () => {
		expect(batchLabelText([])).toBeNull();
	});
});

describe("a single upload at a gap", () => {
	const holder = () => {
		const { state } = load("Text before the upload.\n");
		const view = {
			state: EditorState.create({ doc: state.doc, plugins: [history()] }),
			dispatch: (tr: Transaction) => {
				view.state = view.state.apply(tr);
			},
		};
		return view;
	};

	test("selects the new Image block as one undo step", () => {
		const view = holder();
		const before = view.state.selection;
		const end = view.state.doc.content.size;
		dispatchPlacement(view, placeSelected(view.state, end, result));
		const { selection } = view.state;
		expect(selection).toBeInstanceOf(NodeSelection);
		expect((selection as NodeSelection).node.attrs.name).toBe("Image");
		expect(undoDepth(view.state)).toBe(1);
		undo(view.state, view.dispatch);
		expect(view.state.selection.eq(before)).toBe(true);
	});
});
