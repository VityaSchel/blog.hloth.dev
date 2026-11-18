import "./dom";
import { EditorState, NodeSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { baseKeymap, chainCommands } from "prosemirror-commands";
import { schema } from "../src/mdx-doc/schema";
import { structuralKeys } from "../src/plugins/keys";
import { selectionGuard } from "../src/plugins/selection-guard";
import { callout, paragraph } from "./doc-fixture";

export const keyEvent = (key: string, init: KeyboardEventInit = {}) =>
	new KeyboardEvent("keydown", {
		key,
		code: `Key${key.toUpperCase()}`,
		cancelable: true,
		...init,
	});

export const guardKey = (state: EditorState, event: KeyboardEvent) => {
	const view = new EditorView(document.body, { state });
	const plugin = selectionGuard();
	const handled = plugin.props.handleKeyDown!.call(plugin, view, event);
	const after = view.state;
	view.destroy();
	return { handled, state: after };
};

export const keyCommand = (key: string) =>
	chainCommands(structuralKeys[key], baseKeymap[key]);

export const selectedCallout = () => {
	const doc = schema.nodes.doc.create(null, [
		callout(paragraph("inside")),
		paragraph(""),
	]);
	return EditorState.create({ doc, selection: NodeSelection.create(doc, 0) });
};
