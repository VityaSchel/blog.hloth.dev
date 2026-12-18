import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, redo, undo } from "prosemirror-history";
import { schema } from "../src/mdx-doc/schema";
import { urlBlock } from "../src/chrome/paste-url";
import { setBlockSource } from "../src/chrome/source";
import { autoPreviews } from "../src/previews/plugin";
import type { PreviewStore } from "../src/previews/store";
import type { PreviewTarget } from "../src/previews/targets";
import { paragraph } from "./doc-fixture";

const VIDEO = "https://www.youtube.com/watch?v=abcdefghijk";
const OTHER = "https://www.youtube.com/watch?v=bcdefghijkl";

const editor = () => {
	const asked: PreviewTarget[] = [];
	const store = { request: (target: PreviewTarget) => asked.push(target) };
	const state = EditorState.create({
		doc: schema.nodes.doc.create(null, [paragraph("text")]),
		plugins: [history(), autoPreviews(store as unknown as PreviewStore)],
	});
	const view = new EditorView(document.createElement("div"), { state });
	const run = (command: typeof undo) => command(view.state, view.dispatch);
	return { view, asked, run };
};

const end = (view: EditorView) => view.state.doc.content.size;

describe("autoPreviews", () => {
	test("inserting an Embed asks for its preview; typing asks for nothing", () => {
		const { view, asked } = editor();
		view.dispatch(view.state.tr.insertText("more", 1));
		expect(asked).toEqual([]);
		view.dispatch(view.state.tr.insert(end(view), urlBlock("embed", VIDEO)));
		expect(asked).toEqual([{ name: "Embed", url: VIDEO }]);
		view.dispatch(view.state.tr.insertText("!", 1));
		expect(asked).toHaveLength(1);
		view.destroy();
	});

	test("changing the URL asks for the new one", () => {
		const { view, asked } = editor();
		view.dispatch(view.state.tr.insert(end(view), urlBlock("embed", VIDEO)));
		const pos = view.state.doc.child(0).nodeSize;
		const node = view.state.doc.nodeAt(pos)!;
		view.dispatch(
			view.state.tr.setNodeMarkup(pos, undefined, {
				...node.attrs,
				attributes: [{ kind: "string", name: "url", value: OTHER }],
			}),
		);
		expect(asked.map((target) => target.url)).toEqual([VIDEO, OTHER]);
		view.destroy();
	});

	test("undo and redo that bring a block back ask again", () => {
		const { view, asked, run } = editor();
		view.dispatch(view.state.tr.insert(end(view), urlBlock("card", VIDEO)));
		run(undo);
		expect(asked).toHaveLength(1);
		run(redo);
		expect(asked).toHaveLength(2);
		const pos = view.state.doc.child(0).nodeSize;
		view.dispatch(view.state.tr.delete(pos, end(view)));
		run(undo);
		expect(asked).toHaveLength(3);
		expect(asked.at(-1)).toEqual({ name: "RichLink", url: VIDEO });
		view.destroy();
	});

	test("Edit source that turns a raw block into an Embed asks for it", () => {
		const { view, asked } = editor();
		const raw = schema.nodes.unknownBlock.create({
			mdastType: "mdxFlowExpression",
			value: "{/* raw */}",
		});
		view.dispatch(view.state.tr.insert(end(view), raw));
		expect(asked).toEqual([]);
		const pos = view.state.doc.child(0).nodeSize;
		expect(
			setBlockSource(pos, `<Embed url="${VIDEO}" />`)(
				view.state,
				view.dispatch,
			),
		).toBe(true);
		expect(asked).toEqual([{ name: "Embed", url: VIDEO }]);
		view.destroy();
	});

	test("a replaced document asks only for blocks it did not have", () => {
		const { view, asked } = editor();
		view.dispatch(view.state.tr.insert(end(view), urlBlock("embed", VIDEO)));
		const copy = view.state.doc.copy(view.state.doc.content);
		view.dispatch(view.state.tr.replaceWith(0, end(view), copy.content));
		expect(asked).toHaveLength(1);
		view.dispatch(view.state.tr.insert(end(view), urlBlock("embed", OTHER)));
		expect(asked.map((target) => target.url)).toEqual([VIDEO, OTHER]);
		view.destroy();
	});
});
