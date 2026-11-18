import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, redo, undo } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { editorInputRules } from "../src/plugins/input-rules";
import {
	chromeKey,
	chromeRequests,
	isSlashRequest,
	pendingRequest,
} from "../src/plugins/chrome";
import { activeEmojiQuery, emojiTrigger } from "../src/plugins/emoji-trigger";
import { dismissTrigger, triggerRun } from "../src/plugins/trigger-state";
import type { TriggerName } from "../src/plugins/trigger-specs";
import { typeText } from "./doc-fixture";

export const paragraph = (...content: (string | Node)[]) =>
	schema.nodes.paragraph.create(
		null,
		content
			.filter(Boolean)
			.map((part) => (typeof part === "string" ? schema.text(part) : part)),
	);

export const triggerEditor = (blocks: Node[], caret?: number) => {
	const doc = schema.nodes.doc.create(null, blocks);
	const mounts: string[] = [];
	const state = EditorState.create({
		doc,
		selection: TextSelection.create(doc, caret ?? 1 + blocks[0].content.size),
		plugins: [
			emojiTrigger((_view, query) => {
				mounts.push(query.query);
				return { update: () => undefined, destroy: () => mounts.pop() };
			}),
			history(),
			editorInputRules(),
			chromeRequests(),
		],
	});
	const view = new EditorView(document.createElement("div"), { state });
	const caretAt = (pos: number) =>
		view.dispatch(
			view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)),
		);
	const head = () => view.state.selection.head;
	const domEvent = (type: string, init: KeyboardEventInit = {}) => {
		const event =
			type === "keydown"
				? new KeyboardEvent(type, { cancelable: true, ...init })
				: new FocusEvent(type);
		view.someProp("handleDOMEvents", (handlers) =>
			handlers[type as "keydown"]?.call(view, view, event as KeyboardEvent),
		);
		return event.defaultPrevented;
	};
	return {
		view,
		mounts,
		type: (text: string) => typeText(view, text),
		backspace: (times = 1) => {
			for (let step = 0; step < times; step += 1)
				view.dispatch(view.state.tr.delete(head() - 1, head()));
		},
		caretAt,
		left: (times = 1) => caretAt(head() - times),
		right: (times = 1) => caretAt(head() + times),
		select: (from: number, to: number) =>
			view.dispatch(
				view.state.tr.setSelection(
					TextSelection.create(view.state.doc, from, to),
				),
			),
		paste: (text: string) =>
			view.dispatch(view.state.tr.insertText(text).setMeta("uiEvent", "paste")),
		compose: (text: string) =>
			view.dispatch(view.state.tr.insertText(text).setMeta("composition", 1)),
		commit: (text: string) =>
			view.dispatch(
				view.state.tr.insertText(text, head() - text.length, head()),
			),
		endComposition: async () => {
			domEvent("compositionend");
			await new Promise((resolve) => setTimeout(resolve, 5));
		},
		undo: () => undo(view.state, view.dispatch),
		redo: () => redo(view.state, view.dispatch),
		press: (key: string, init: KeyboardEventInit = {}) =>
			domEvent("keydown", { key, ...init }),
		blur: () => domEvent("blur"),
		focus: () => domEvent("focus"),
		dismiss: (name: TriggerName) => dismissTrigger(view, name),
		closeChrome: () => view.dispatch(view.state.tr.setMeta(chromeKey, null)),
		mode: (name: TriggerName) => triggerRun(view.state, name)?.mode ?? null,
		slashOpen: () => {
			const request = pendingRequest(view.state);
			return isSlashRequest(request) ? request.slash : null;
		},
		emoji: () => activeEmojiQuery(view.state),
		text: () => view.state.doc.textContent,
	};
};

export type TriggerEditor = ReturnType<typeof triggerEditor>;

export const lineEditor = (text = "", caret?: number) =>
	triggerEditor([paragraph(text)], caret);
