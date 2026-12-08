import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { history } from "prosemirror-history";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { toggleHeaderRow } from "../src/chrome/tables";
import { tableKeyDown } from "../src/chrome/table-keys";
import { byName, find } from "./doc-fixture";

const FRONT = '---\ntitle: "Tables"\n---\n\nBefore.\n\n';
const AFTER = "\nAfter.\n";
export const NAMED = "|  A  |  B |\n| :-: | -: |\n|  c  |  d |\n|  e  |  f |\n";
export const HEADLESS =
	"|     |    |\n| :-: | -: |\n|  A  |  B |\n|  c  |  d |\n|  e  |  f |\n";

const views: EditorView[] = [];
export const destroyViews = () =>
	views.splice(0).forEach((view) => view.destroy());

export const mount = (table: string) => {
	const baseline = createBaseline(`${FRONT}${table}${AFTER}`);
	const doc = docFromBaseline(baseline);
	const state = EditorState.create({ doc, plugins: [history()] });
	const view = new EditorView(document.createElement("div"), { state });
	views.push(view);
	const at = () => find(view.state.doc, byName("table"));
	const node = () => view.state.doc.nodeAt(at())!;
	const bytes = () =>
		serializeDoc(view.state.doc, baseline)
			.split("Before.\n\n")[1]
			.split(AFTER)[0];
	const toggle = () => toggleHeaderRow(at())(view.state, view.dispatch);
	return { view, at, node, bytes, toggle };
};

export const caretIn = (view: EditorView, text: string) => {
	const cell = find(
		view.state.doc,
		(node: PmNode) =>
			node.type.name === "tableCell" && node.textContent === text,
	);
	const at = cell + 1 + view.state.doc.nodeAt(cell)!.content.size;
	view.dispatch(
		view.state.tr.setSelection(TextSelection.create(view.state.doc, at)),
	);
};

export const press = (view: EditorView, key: string, shiftKey = false) =>
	tableKeyDown(view, new KeyboardEvent("keydown", { key, shiftKey }));

export const headerCells = (node: PmNode) => {
	let count = 0;
	node.descendants((child) => {
		if (child.type.name === "tableCell" && child.attrs.header) count += 1;
	});
	return count;
};
