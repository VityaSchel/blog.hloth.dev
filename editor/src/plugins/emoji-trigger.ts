import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { mount, unmount } from "svelte";
import { writable, type Readable } from "svelte/store";
import { emojiNode } from "../chrome/component-commands";
import { filterEmoji, stepLabel } from "../chrome/palette";
import {
	activeEmojiQuery,
	applyTriggers,
	closeTrigger,
	composeTriggers,
	dismissTrigger,
	focusTriggers,
	highlightEmoji,
	initialTriggers,
	syncSlashRequest,
	triggerKey,
	type EmojiQuery,
	type TriggerState,
} from "./trigger-state";
import EmojiPopover from "../ui/EmojiPopover.svelte";

export { activeEmojiQuery, type EmojiQuery };

export type CaretPicker = {
	state: Readable<EmojiQuery>;
	anchor: () => DOMRect;
	pick: (code: string) => void;
	highlight: (code: string) => void;
};

type PickerUi = {
	update: (query: EmojiQuery) => void;
	destroy: () => void;
};

type PickerFactory = (view: EditorView, query: EmojiQuery) => PickerUi;

const GRID_COLUMNS = 7;

const pickEmoji = (view: EditorView, code: string) => {
	const active = activeEmojiQuery(view.state);
	if (!active) return false;
	const { head } = view.state.selection;
	view.dispatch(
		view.state.tr
			.replaceWith(active.colon, head, emojiNode(code))
			.scrollIntoView(),
	);
	view.focus();
	return true;
};

const STEPS: Record<string, number> = {
	ArrowLeft: -1,
	ArrowRight: 1,
	ArrowUp: -GRID_COLUMNS,
	ArrowDown: GRID_COLUMNS,
};

const handleKey = (view: EditorView, event: KeyboardEvent) => {
	const active = activeEmojiQuery(view.state);
	if (!active || event.isComposing) return false;
	if (event.metaKey || event.ctrlKey || event.altKey) return false;
	const codes = filterEmoji(active.query).map((entry) => entry.code);
	if (event.key === "Escape") dismissTrigger(view, "emoji");
	else if (!codes.length) return false;
	else if (event.key === "Enter" || event.key === "Tab")
		pickEmoji(view, active.highlighted || codes[0]);
	else if (event.key in STEPS)
		highlightEmoji(
			view,
			stepLabel(codes, active.highlighted, STEPS[event.key]),
		);
	else return false;
	event.preventDefault();
	return true;
};

const caretRect = (view: EditorView, colon: number) => {
	const at = Math.min(colon, view.state.doc.content.size);
	const box = view.coordsAtPos(at);
	return new DOMRect(box.left, box.top, 0, box.bottom - box.top);
};

const popoverPicker: PickerFactory = (view, initial) => {
	const state = writable(initial);
	let colon = initial.colon;
	const host = view.dom.ownerDocument.createElement("div");
	view.dom.ownerDocument.body.append(host);
	const caret: CaretPicker = {
		state,
		anchor: () => caretRect(view, colon),
		pick: (code) => void pickEmoji(view, code),
		highlight: (code) => highlightEmoji(view, code),
	};
	const component = mount(EmojiPopover, {
		target: host,
		props: { view, caret, onclose: () => closeTrigger(view, "emoji") },
	});
	return {
		update: (next) => {
			colon = next.colon;
			state.set(next);
		},
		destroy: () => {
			void unmount(component);
			host.remove();
		},
	};
};

export const emojiTrigger = (picker: PickerFactory = popoverPicker) =>
	new Plugin<TriggerState>({
		key: triggerKey,
		state: {
			init: initialTriggers,
			apply: (tr, value, _previous, next) => applyTriggers(tr, value, next),
		},
		appendTransaction: (transactions, _previous, state) =>
			syncSlashRequest(transactions, state),
		props: {
			handleDOMEvents: {
				keydown: handleKey,
				compositionend: (view) => composeTriggers(view),
				focus: (view) => void focusTriggers(view, true),
				blur: (view) => void focusTriggers(view, false),
			},
		},
		view: () => {
			let ui: PickerUi | null = null;
			return {
				update(view) {
					const active = activeEmojiQuery(view.state);
					if (!active) {
						ui?.destroy();
						ui = null;
					} else if (ui) ui.update(active);
					else ui = picker(view, active);
				},
				destroy() {
					ui?.destroy();
				},
			};
		},
	});
