import "./dom";
import { describe, expect, test } from "bun:test";
import { EditorState, TextSelection } from "prosemirror-state";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { componentByName } from "../src/chrome/insert-components";
import { urlBlock } from "../src/chrome/paste-url";
import { addCaption } from "../src/chrome/blocks";
import { jsxAttributes } from "../src/mdx-doc/attributes";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";

const URL = "https://www.youtube.com/watch?v=SaXj8yW1Sps";
const BARE = `Before.\n\n<Embed url="${URL}" />\n\nAfter.\n`;
const CAPTIONED = `Before.\n\n<Embed url="${URL}">\n\tA talk\n</Embed>\n\nAfter.\n`;

const { content, rootTag, slotTag } = componentSpec("Image")!;

const embedAt = (doc: PmNode) => {
	let at = -1;
	doc.forEach((node, offset) => {
		if (node.attrs.name === "Embed") at = offset;
	});
	return at;
};

const opened = (source: string) => {
	const baseline = createBaseline(source);
	const doc = docFromBaseline(baseline);
	return { baseline, state: EditorState.create({ doc }) };
};

describe("an embed's caption is its children, as an image's is", () => {
	test("the spec has the image's caption slot and no caption prop", () => {
		const embed = componentSpec("Embed")!;
		expect({ content, rootTag, slotTag }).toEqual({
			content: embed.content,
			rootTag: embed.rootTag,
			slotTag: embed.slotTag,
		});
		expect(embed.props.map(({ name }) => name)).toEqual([
			"url",
			"service",
			"ar",
		]);
	});

	test("the insert palette and the paste menu write a bare embed", () => {
		const inserted = componentByName("Embed");
		const pasted = urlBlock("embed", URL);
		expect(jsxAttributes(inserted)).toEqual([
			{ kind: "string", name: "url", value: "" },
		]);
		expect(jsxAttributes(pasted)).toEqual([
			{ kind: "string", name: "url", value: URL },
		]);
		expect([inserted.textContent, pasted.childCount]).toEqual(["", 0]);
		const { baseline, state } = opened("Before.\n");
		const doc = state.doc.copy(
			state.doc.content.append(Fragment.from([inserted, pasted])),
		);
		expect(serializeDoc(doc, baseline)).toBe(
			`Before.\n\n<Embed url="" />\n\n<Embed url="${URL}" />\n`,
		);
	});

	test("Add caption and typing write the caption as tab-indented children", () => {
		const { baseline, state } = opened(BARE);
		let next = state;
		addCaption(embedAt(state.doc))(state, (tr) => (next = next.apply(tr)));
		expect(next.selection.$from.parent.type.name).toBe("paragraph");
		expect(serializeDoc(next.doc, baseline)).toBe(BARE);
		next = next.apply(next.tr.insertText("A talk"));
		expect(serializeDoc(next.doc, baseline)).toBe(CAPTIONED);
	});

	test("editing and emptying the caption rewrite only the embed", () => {
		const { baseline, state } = opened(CAPTIONED);
		const caption = embedAt(state.doc) + 1;
		const end = caption + 1 + "A talk".length;
		const edited = state.apply(state.tr.insertText(" by me", end));
		expect(serializeDoc(edited.doc, baseline)).toBe(
			CAPTIONED.replace("A talk", "A talk by me"),
		);
		const emptied = state.apply(state.tr.delete(caption + 1, end));
		expect(serializeDoc(emptied.doc, baseline)).toBe(BARE);
		const removed = state.apply(
			state.tr.delete(caption, caption + 2 + "A talk".length),
		);
		expect(removed.doc.child(1).childCount).toBe(0);
		expect(serializeDoc(removed.doc, baseline)).toBe(BARE);
	});

	test("the caption keeps the caret like an image caption", () => {
		const { state } = opened(CAPTIONED);
		const inside = embedAt(state.doc) + 2;
		const caret = state.apply(
			state.tr.setSelection(TextSelection.create(state.doc, inside)),
		);
		expect(caret.selection.$from.node(-1).attrs.name).toBe("Embed");
	});
});
