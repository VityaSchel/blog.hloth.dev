import { NodeSelection } from "prosemirror-state";
import { closeHistory } from "prosemirror-history";
import type { EditorView } from "prosemirror-view";
import { jsxAttributes, withAttribute } from "../mdx-doc/attributes";
import { requestChrome } from "../plugins/chrome";
import { ACCEPT, pickFiles } from "../media/client";
import { requestAssetUpload } from "../media/replace";
import type { BlankCopy } from "./states";
import { startContent } from "./placeholder";
import { cardAt, openSettings, selectAt } from "./blank-registry";

const pickInto = async (view: EditorView, pos: number, copy: BlankCopy) => {
	const files = await pickFiles({
		accept: ACCEPT[copy.accept ?? "image"],
		multiple: copy.multiple,
	});
	if (!files.length || !selectAt(view, pos)) return;
	requestAssetUpload({ files, propName: copy.prop ?? "src" });
};

export const runAction = (view: EditorView, pos: number, copy: BlankCopy) => {
	if (copy.run === "pick") return void pickInto(view, pos, copy);
	if (copy.run === "content") return void startContent(view, pos);
	if (copy.run === "settings") return void openSettings(view, pos);
	selectAt(view, pos, false);
	cardAt(view, pos)?.run();
};

export const applyUrl = (
	view: EditorView,
	pos: number,
	copy: BlankCopy,
	url: string,
	settings: boolean,
) => {
	const node = view.state.doc.nodeAt(pos);
	if (!node) return;
	const attributes = withAttribute(jsxAttributes(node), copy.prop ?? "url", {
		kind: "string",
		value: url,
	});
	const tr = closeHistory(view.state.tr).setNodeMarkup(pos, undefined, {
		...node.attrs,
		attributes,
	});
	view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
	view.focus();
	if (settings) requestChrome(view, "inspect");
};
