import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { schema } from "../src/mdx-doc/schema";
import { withTrailingParagraph } from "../src/mdx-doc/normalize";
import { trailingParagraph } from "../src/plugins/trailing";
import { emojiClick, emojiTargetKey } from "../src/plugins/click";
import {
	addPlaceholder,
	placeholderPosition,
	removePlaceholder,
	uploadKey,
	uploads,
} from "../src/plugins/upload";
import { insertAssetAt } from "../src/insert";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { callout, paragraph } from "./doc-fixture";

const mount = (doc: ReturnType<typeof schema.node>) => {
	const state = EditorState.create({
		doc,
		plugins: [trailingParagraph(), emojiClick(), uploads()],
	});
	const view = new EditorView(document.body, { state });
	return view;
};

describe("trailing paragraph", () => {
	test("normalization appends a paragraph only when the document ends with something else", () => {
		const doc = schema.nodes.doc.create(null, [
			paragraph("a"),
			callout(paragraph("inside")),
		]);
		const normalized = withTrailingParagraph(doc);
		expect(normalized.childCount).toBe(3);
		expect(normalized.lastChild?.type.name).toBe("paragraph");
		expect(withTrailingParagraph(normalized)).toBe(normalized);
	});

	test("the plugin restores the paragraph after it is deleted", () => {
		const view = mount(
			withTrailingParagraph(
				schema.nodes.doc.create(null, [
					paragraph("a"),
					callout(paragraph("inside")),
				]),
			),
		);
		const end = view.state.doc.content.size;
		view.dispatch(view.state.tr.delete(end - 2, end));
		expect(view.state.doc.lastChild?.type.name).toBe("paragraph");
		expect(view.state.doc.childCount).toBe(3);
		view.destroy();
	});
});

describe("emoji click state", () => {
	test("the target follows document changes and clears on request", () => {
		const emoji = schema.nodes.emoji.create({
			name: "Emoji",
			attributes: [{ kind: "string", name: "icon", value: "cool" }],
		});
		const view = mount(
			schema.nodes.doc.create(null, [
				schema.nodes.paragraph.create(null, [schema.text("hi "), emoji]),
				paragraph(""),
			]),
		);
		view.dispatch(
			view.state.tr.setMeta(emojiTargetKey, { pos: 4, icon: "cool" }),
		);
		view.dispatch(view.state.tr.insertText("!!", 1));
		expect(emojiTargetKey.getState(view.state)).toEqual({
			pos: 6,
			icon: "cool",
		});
		view.dispatch(view.state.tr.setMeta(emojiTargetKey, null));
		expect(emojiTargetKey.getState(view.state)).toBeNull();
		view.destroy();
	});
});

describe("upload placeholders", () => {
	test("a placeholder keeps its place while the author types and the asset lands there", () => {
		const view = mount(
			schema.nodes.doc.create(null, [paragraph("first"), paragraph("second")]),
		);
		const id = addPlaceholder(view, 7, "photo.png");
		expect(view.dom.querySelector(".postkit-upload")?.textContent).toBe(
			"Converting photo.png…",
		);
		view.dispatch(
			view.state.tr
				.setSelection(TextSelection.create(view.state.doc, 1))
				.insertText("AB", 1),
		);
		expect(placeholderPosition(view.state, id)).toBe(9);
		removePlaceholder(view, id);
		expect(uploadKey.getState(view.state)?.find().length).toBe(0);
		insertAssetAt(
			componentSpec("Image")!,
			["photo"],
			9,
		)(view.state, view.dispatch);
		const names = view.state.doc.content.content.map((node) => node.type.name);
		expect(names).toEqual(["paragraph", "image", "paragraph"]);
		expect(view.state.doc.child(0).textContent).toBe("ABfirst");
		expect(view.state.doc.child(2).textContent).toBe("second");
		expect(view.state.doc.child(1).attrs.attributes).toEqual([
			{ kind: "expression", name: "src", value: "photo" },
			{ kind: "string", name: "alt", value: "" },
		]);
		view.destroy();
	});
});
