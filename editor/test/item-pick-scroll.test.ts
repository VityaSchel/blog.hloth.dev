import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, NodeSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { itemPositions } from "../src/media/carousel";
import { extendItems } from "../src/media/item-keys";
import { itemSelectionPlugin } from "../src/media/item-selection-plugin";
import { albums, POST, session } from "./album-items-fixture";

type Scrolled = { node: Element; options: unknown };

const scrolled: Scrolled[] = [];
const native = Element.prototype.scrollIntoView;

beforeEach(() => {
	scrolled.length = 0;
	Element.prototype.scrollIntoView = function (this: Element, options) {
		scrolled.push({ node: this, options });
	};
});

afterEach(() => {
	Element.prototype.scrollIntoView = native;
});

const NEAREST = { block: "nearest", inline: "nearest" };

const pickFrom = (kind: number, index: number) => {
	const { doc } = session(POST);
	const album = albums(doc)[kind]!;
	const state = EditorState.create({
		doc,
		plugins: [itemSelectionPlugin()],
		selection: NodeSelection.create(doc, itemPositions(album)[index]!),
	});
	const view = new EditorView(document.createElement("div"), { state });
	return { view, album };
};

const extend = (view: EditorView, direction: -1 | 1) => {
	extendItems(direction)(view.state, view.dispatch);
	scrolled.length = 0;
	view.someProp("handleScrollToSelection", (handle) => handle(view));
	return scrolled.map(({ node, options }) => ({
		item: itemIndex(view, node),
		options,
	}));
};

const itemIndex = (view: EditorView, node: Element) => {
	for (const album of albums(view.state.doc)) {
		const at = itemPositions(album).findIndex(
			(pos) => view.nodeDOM(pos) === node,
		);
		if (at >= 0) return `${album.node.type.name} ${at}`;
	}
	return "elsewhere";
};

describe("extending a pick scrolls like keyboard focus", () => {
	test("⇧→ and ⇧← bring only the head item into view, nearest on both axes", () => {
		for (const kind of [0, 1]) {
			const { view, album } = pickFrom(kind, 0);
			const count = album.node.childCount;
			expect(extend(view, 1)).toEqual([
				{ item: `${album.node.type.name} 1`, options: NEAREST },
			]);
			if (count > 2)
				expect(extend(view, 1)).toEqual([
					{ item: `${album.node.type.name} 2`, options: NEAREST },
				]);
			view.destroy();
		}
		const { view, album } = pickFrom(0, 2);
		expect(extend(view, -1)).toEqual([
			{ item: `${album.node.type.name} 1`, options: NEAREST },
		]);
		view.destroy();
	});

	test("a single picked item leaves scrolling to ProseMirror", () => {
		const { view } = pickFrom(0, 0);
		expect(
			view.someProp("handleScrollToSelection", (handle) => handle(view)),
		).toBeFalsy();
		expect(scrolled).toEqual([]);
		view.destroy();
	});
});
