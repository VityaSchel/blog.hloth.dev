import { describe, expect, test } from "bun:test";
import { EditorState, type Transaction } from "prosemirror-state";
import { history, undo } from "prosemirror-history";
import { dispatchPlacement, placeUpload } from "../src/media/place";
import { load, result } from "./carousel-fixture";

const imagesIn = (state: EditorState) => {
	let count = 0;
	state.doc.descendants((node) => {
		if (node.type.name === "image") count += 1;
	});
	return count;
};

const withHistory = () => {
	const { state } = load("Text before the upload.\n");
	return EditorState.create({ doc: state.doc, plugins: [history()] });
};

const holder = (initial: EditorState) => {
	const view = {
		state: initial,
		dispatch: (tr: Transaction) => {
			view.state = view.state.apply(tr);
		},
	};
	return view;
};

const deleteImage = (state: EditorState) => {
	let at = -1;
	state.doc.descendants((node, pos) => {
		if (node.type.name === "image" && at < 0) at = pos;
	});
	return state.tr.delete(at, at + state.doc.nodeAt(at)!.nodeSize);
};

const undoOnce = (state: EditorState) => {
	let next = state;
	undo(state, (tr) => (next = state.apply(tr)));
	return next;
};

describe("a finished upload is its own undo step", () => {
	test("deleting the image right after it lands undoes back to the image", () => {
		const view = holder(withHistory());
		const end = view.state.doc.content.size;
		dispatchPlacement(view, placeUpload(view.state, end, result));
		expect(imagesIn(view.state)).toBe(1);
		view.dispatch(deleteImage(view.state));
		expect(imagesIn(view.state)).toBe(0);
		const undone = undoOnce(view.state);
		expect(imagesIn(undone)).toBe(1);
		expect(imagesIn(undoOnce(undone))).toBe(0);
	});
});
