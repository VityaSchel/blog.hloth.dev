import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { byName, find } from "./doc-fixture";

const SOURCE = '---\ntitle: "Code"\n---\n\n**Bold** text.\n\n```\nfence\n```\n';

describe("inline text entering a code block", () => {
	test("pasted bold text lands in the fence without marks", () => {
		const baseline = createBaseline(SOURCE);
		const state = EditorState.create({ doc: docFromBaseline(baseline) });
		const view = new EditorView(document.createElement("div"), { state });
		const code = find(view.state.doc, byName("codeBlock"));
		const inside = code + 1 + view.state.doc.nodeAt(code)!.content.size;
		view.dispatch(
			view.state.tr.setSelection(TextSelection.create(view.state.doc, inside)),
		);
		view.pasteHTML("<p><strong>Bold</strong> text.</p>");
		const file = serializeDoc(view.state.doc, baseline);
		expect(file).toContain("```\nfenceBold text.\n```");
		view.destroy();
	});
});
