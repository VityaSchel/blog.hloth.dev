import { Plugin, type EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { schema } from "../mdx-doc/schema";
import { tableKeyDown } from "../chrome/table-keys";
import { definitionAround } from "../footnotes";
import { contextMenu } from "./context-menu";
import {
	chromeKey,
	type ChromeRequest,
	type ContextRequest,
	type SlashRequest,
} from "./chrome-key";

export { chromeKey, type SlashRequest } from "./chrome-key";

export const isSlashRequest = (
	request: ChromeRequest,
): request is SlashRequest =>
	typeof request === "object" && request !== null && "slash" in request;

export const isContextRequest = (
	request: ChromeRequest,
): request is ContextRequest =>
	typeof request === "object" && request !== null && "context" in request;

export const slashQuery = (state: EditorState, at: number): string | null => {
	const { selection } = state;
	if (!selection.empty || selection.head < at + 1) return null;
	const $at = state.doc.resolve(at);
	const $head = selection.$head;
	if ($at.parent !== $head.parent || $at.parent.type !== schema.nodes.paragraph)
		return null;
	if (definitionAround($at) !== null) return null;
	if ($at.parent.textBetween($at.parentOffset, $at.parentOffset + 1) !== "/")
		return null;
	return $head.parent.textBetween($at.parentOffset + 1, $head.parentOffset);
};

export type SlashFollow = (
	query: string | null,
	slash: number,
	lastHit: number,
) => SlashRequest | null;

let followSlash: SlashFollow = (query, slash) =>
	query === null || /^\s/.test(query) ? null : { slash, hit: query.length };

export const followSlashWith = (follow: SlashFollow) => {
	followSlash = follow;
};

export const chromeRequests = () =>
	new Plugin<ChromeRequest>({
		key: chromeKey,
		state: {
			init: () => null,
			apply: (tr, value, _previous, next) => {
				const meta = tr.getMeta(chromeKey) as ChromeRequest | undefined;
				const request = meta === undefined ? value : meta;
				if (!isSlashRequest(request)) return request;
				const at =
					meta === undefined
						? tr.mapping.map(request.slash, -1)
						: request.slash;
				return followSlash(slashQuery(next, at), at, request.hit ?? 0);
			},
		},
		props: { handleDOMEvents: { keydown: tableKeyDown } },
		view: (view) =>
			contextMenu(view, (context) => requestChrome(view, { context })),
	});

export const requestChrome = (view: EditorView, request: ChromeRequest) => {
	view.dispatch(view.state.tr.setMeta(chromeKey, request));
	return true;
};

export const pendingRequest = (state: EditorState) =>
	chromeKey.getState(state) ?? null;

export const dropSlashText = (view: EditorView, slash: number | null) => {
	if (slash === null) return;
	view.dispatch(
		view.state.tr
			.delete(slash, view.state.selection.head)
			.setMeta(chromeKey, null),
	);
};
