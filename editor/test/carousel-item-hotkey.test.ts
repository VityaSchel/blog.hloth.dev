import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, NodeSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { chromeKey } from "../src/plugins/chrome-key";
import { editorPlugins } from "../src/setup";
import { alone, items, opened } from "./carousel-caption-fixture";
import { guardKey, keyEvent } from "./key-fixture";

const MODS = [{ metaKey: true }, { ctrlKey: true }];

const selected = (pos: number, plugins = editorPlugins()) => {
	const { doc } = opened().state;
	return EditorState.create({
		doc,
		plugins,
		selection: NodeSelection.create(doc, pos),
	});
};

const askedBy = (state: EditorState, init: KeyboardEvent) => {
	const view = new EditorView(document.createElement("div"), { state });
	view.someProp("handleKeyDown", (handle) => handle(view, init));
	const asked = chromeKey.getState(view.state);
	const same = view.state.doc.eq(state.doc);
	view.destroy();
	return { asked, same };
};

const firstPicture = () => items(opened().state.doc, "carousel")[0]!;
const slash = (mod: KeyboardEventInit) =>
	keyEvent("/", { code: "Slash", ...mod });

describe("⌘/ on a clicked picture", () => {
	test("the selection guard lets the chord through to Block actions", () => {
		for (const pos of [firstPicture(), alone(opened().state.doc)])
			for (const mod of MODS)
				expect(guardKey(selected(pos, []), slash(mod)).handled).toBe(false);
		const asked = MODS.map(
			(mod) => askedBy(selected(firstPicture()), slash(mod)).asked,
		);
		expect(asked).toContain("block");
	});

	test("other chords on a selected picture are still swallowed", () => {
		for (const mod of MODS) {
			const bold = keyEvent("b", mod);
			expect(guardKey(selected(firstPicture(), []), bold).handled).toBe(true);
			expect(askedBy(selected(firstPicture()), bold)).toEqual({
				asked: null,
				same: true,
			});
		}
	});
});
