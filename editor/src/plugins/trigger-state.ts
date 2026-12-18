import {
	PluginKey,
	type EditorState,
	type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { chromeKey, isSlashRequest, pendingRequest } from "./chrome";
import { filterEmoji } from "../chrome/palette";
import {
	stepTrigger,
	triggerQuery,
	type TriggerEvent,
	type TriggerRun,
} from "./trigger-machine";
import { slashHit, triggerSpecs, type TriggerName } from "./trigger-specs";

export type EmojiQuery = { colon: number; query: string; highlighted: string };

export type TriggerState = {
	focused: boolean;
	slash: TriggerRun | null;
	emoji: TriggerRun | null;
	picker: EmojiQuery | null;
};

type TriggerMeta =
	| { dismiss: TriggerName }
	| { close: TriggerName }
	| { focused: boolean }
	| { highlight: string }
	| { composed: true }
	| { synced: true };

export const triggerKey = new PluginKey<TriggerState>("triggers");

const metaOf = (tr: Transaction) =>
	tr.getMeta(triggerKey) as TriggerMeta | undefined;

const eventFor = (
	name: TriggerName,
	tr: Transaction,
): TriggerEvent | undefined => {
	const meta = metaOf(tr);
	if (!meta)
		return name === "slash" && tr.getMeta(chromeKey) === null
			? "close"
			: undefined;
	if ("dismiss" in meta && meta.dismiss === name) return "dismiss";
	if ("close" in meta && meta.close === name) return "close";
	if ("focused" in meta) return meta.focused ? "refresh" : "close";
	return undefined;
};

const followPicker = (
	state: EditorState,
	run: TriggerRun | null,
	previous: EmojiQuery | null,
	highlight?: string,
): EmojiQuery | null => {
	if (run?.mode !== "open") return null;
	const query = triggerQuery(state, run.at) ?? "";
	const same = previous?.colon === run.at && previous.query === query;
	if (same && highlight === undefined) return previous;
	const codes: string[] = filterEmoji(query).map((entry) => entry.code);
	const wanted = highlight ?? (same ? previous.highlighted : undefined);
	const highlighted =
		wanted !== undefined && codes.includes(wanted) ? wanted : (codes[0] ?? "");
	return { colon: run.at, query, highlighted };
};

export const initialTriggers = (): TriggerState => ({
	focused: true,
	slash: null,
	emoji: null,
	picker: null,
});

export const applyTriggers = (
	tr: Transaction,
	value: TriggerState,
	next: EditorState,
): TriggerState => {
	const meta = metaOf(tr);
	const focused = meta && "focused" in meta ? meta.focused : value.focused;
	const step = (name: TriggerName) =>
		stepTrigger(triggerSpecs[name], value[name], tr, next, {
			focused,
			event: eventFor(name, tr),
			composed: meta !== undefined && "composed" in meta,
		});
	const slash = step("slash");
	const emoji = step("emoji");
	const highlight = meta && "highlight" in meta ? meta.highlight : undefined;
	const picker = followPicker(next, emoji, value.picker, highlight);
	const unchanged =
		focused === value.focused &&
		slash === value.slash &&
		emoji === value.emoji &&
		picker === value.picker;
	return unchanged ? value : { focused, slash, emoji, picker };
};

export const syncSlashRequest = (
	transactions: readonly Transaction[],
	state: EditorState,
) => {
	if (transactions.some((tr) => metaOf(tr) && "synced" in metaOf(tr)!))
		return null;
	const run = triggerKey.getState(state)?.slash;
	const wanted = run?.mode === "open" ? run.at : null;
	const request = pendingRequest(state);
	const current = isSlashRequest(request) ? request.slash : null;
	if (wanted === current) return null;
	if (wanted !== null && request !== null && current === null) return null;
	const query = wanted === null ? null : triggerQuery(state, wanted);
	return state.tr
		.setMeta(
			chromeKey,
			wanted === null ? null : { slash: wanted, hit: slashHit(query ?? "") },
		)
		.setMeta(triggerKey, { synced: true });
};

export const triggerRun = (state: EditorState, name: TriggerName) =>
	triggerKey.getState(state)?.[name] ?? null;

export const QUERY_TIME = 1;

export const joinQuery = (state: EditorState, tr: Transaction) =>
	tr.docChanged && triggerRun(state, "slash")?.mode === "open"
		? tr.setTime(QUERY_TIME)
		: tr;

export const activeEmojiQuery = (state: EditorState) =>
	triggerKey.getState(state)?.picker ?? null;

const send = (view: EditorView, meta: TriggerMeta) => {
	if (!view.isDestroyed) view.dispatch(view.state.tr.setMeta(triggerKey, meta));
};

export const dismissTrigger = (view: EditorView, name: TriggerName) => {
	if (triggerRun(view.state, name)?.mode === "open")
		send(view, { dismiss: name });
};

export const closeTrigger = (view: EditorView, name: TriggerName) => {
	if (triggerRun(view.state, name)?.mode === "open")
		send(view, { close: name });
};

export const focusTriggers = (view: EditorView, focused: boolean) => {
	if (triggerKey.getState(view.state)?.focused !== focused)
		send(view, { focused });
};

export const highlightEmoji = (view: EditorView, code: string) => {
	if (activeEmojiQuery(view.state)?.highlighted !== code)
		send(view, { highlight: code });
};

export const composeTriggers = (view: EditorView) =>
	void setTimeout(() => {
		if (!view.isDestroyed && !view.composing) send(view, { composed: true });
	});
