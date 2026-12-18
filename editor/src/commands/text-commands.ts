import type { Command } from "prosemirror-state";
import { schema } from "../mdx-doc/schema";
import { activeInlineStyle, setInlineStyle } from "../chrome/inline-styles";
import { requestChrome } from "../plugins/chrome";

export const always =
	(command: Command): Command =>
	(state, dispatch, view) => {
		command(state, dispatch, view);
		return true;
	};

export const insertHardBreak: Command = (state, dispatch) => {
	dispatch?.(
		state.tr
			.replaceSelectionWith(schema.nodes.hardBreak.create())
			.scrollIntoView(),
	);
	return true;
};

export const toggleInlineStyle =
	(key: "code" | "mark"): Command =>
	(state, dispatch, view) =>
		setInlineStyle(activeInlineStyle(state)?.key === key ? null : key)(
			state,
			dispatch,
			view,
		);

export const openLinkEditor: Command = (state, _dispatch, view) =>
	view && !state.selection.empty ? requestChrome(view, "link") : false;

const TOOLBAR = '[role="toolbar"][aria-label="Formatting"]';
const ENABLED = "button:not(:disabled, [data-disabled], [aria-disabled=true])";

export const focusToolbar: Command = (_state, _dispatch, view) => {
	const bar = view?.dom.ownerDocument.querySelector(TOOLBAR);
	const first = bar?.querySelector<HTMLElement>(ENABLED);
	if (!first) return false;
	first.focus();
	return true;
};
