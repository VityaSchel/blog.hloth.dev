import type { EditorState, Transaction } from "prosemirror-state";
import { OBJECT, type TriggerSpec } from "./trigger-specs";
import {
	erasedInside,
	HISTORY,
	inputKind,
	touches,
	type InputKind,
} from "./trigger-input";

export type TriggerMode = "open" | "closed" | "dismissed";

export type TriggerRun = { at: number; mode: TriggerMode; typed: boolean };

export type TriggerEvent = "dismiss" | "close" | "refresh";

export type TriggerContext = {
	focused: boolean;
	event?: TriggerEvent;
	composed?: boolean;
};

export const triggerQuery = (state: EditorState, at: number) => {
	const { selection } = state;
	if (!selection.empty || selection.head <= at) return null;
	const $at = state.doc.resolve(at);
	const { $head } = selection;
	if ($at.parent !== $head.parent) return null;
	return $at.parent.textBetween(
		$at.parentOffset + 1,
		$head.parentOffset,
		undefined,
		OBJECT,
	);
};

const holdsTrigger = (spec: TriggerSpec, state: EditorState, at: number) =>
	at >= 0 &&
	at < state.doc.content.size &&
	state.doc.textBetween(at, at + 1, undefined, OBJECT) === spec.char;

const RESTORE_REACH = 64;

const restoredTrigger = (
	spec: TriggerSpec,
	tr: Transaction,
	state: EditorState,
) => {
	const { $head } = state.selection;
	if (!$head.parent.inlineContent) return null;
	const reach = Math.min($head.parentOffset, RESTORE_REACH);
	const text = $head.parent.textBetween(
		$head.parentOffset - reach,
		$head.parentOffset,
		undefined,
		OBJECT,
	);
	const offset = text.lastIndexOf(spec.char);
	if (offset < 0) return null;
	const at = $head.pos - reach + offset;
	return touches(tr, at, $head.pos) && opensAt(spec, state, at) ? at : null;
};

const composedTrigger = (spec: TriggerSpec, state: EditorState) => {
	const { selection } = state;
	const at = selection.head - 1;
	return selection.empty && holdsTrigger(spec, state, at) ? at : null;
};

const newRun = (
	spec: TriggerSpec,
	tr: Transaction,
	state: EditorState,
	kind: InputKind,
	{ composed = false, revive = false } = {},
): TriggerRun | null => {
	if (composed) {
		const at = composedTrigger(spec, state);
		return at === null ? null : { at, mode: "closed", typed: true };
	}
	if (!state.selection.empty) return null;
	const typed = tr.getMeta(HISTORY) === undefined;
	const at = state.selection.head - 1;
	if (typed && kind !== "typed") return null;
	if (typed && holdsTrigger(spec, state, at) && touches(tr, at, at + 1))
		return { at, mode: "closed", typed };
	if (typed && !revive) return null;
	const restored = restoredTrigger(spec, tr, state);
	return restored === null ? null : { at: restored, mode: "closed", typed };
};

const caretIn = (state: EditorState, at: number) => {
	const { $head } = state.selection;
	return $head.pos > at && state.doc.resolve(at).parent === $head.parent;
};

const runEnd = (state: EditorState, at: number) =>
	caretIn(state, at) ? state.selection.head : at + 1;

const retyped = (
	run: TriggerRun,
	tr: Transaction,
	state: EditorState,
	kind: InputKind,
	composed = false,
) => {
	if (composed) return run.typed || caretIn(state, run.at);
	if (kind !== "typed" && kind !== "foreign") return run.typed;
	if (!touches(tr, run.at, runEnd(state, run.at))) return run.typed;
	return kind === "typed" || (run.typed && run.mode === "open");
};

const mapRun = (
	spec: TriggerSpec,
	run: TriggerRun | null,
	tr: Transaction,
	state: EditorState,
): TriggerRun | null => {
	if (!run) return null;
	const mapped = tr.mapping.mapResult(run.at, 1);
	if (mapped.deletedAfter || !holdsTrigger(spec, state, mapped.pos))
		return null;
	return mapped.pos === run.at ? run : { ...run, at: mapped.pos };
};

const withTyped = (
	run: TriggerRun | null,
	tr: Transaction,
	state: EditorState,
	kind: InputKind,
	composed?: boolean,
) => {
	if (!run) return null;
	const typed = retyped(run, tr, state, kind, composed);
	return typed === run.typed ? run : { ...run, typed };
};

const endDismissal = (
	run: TriggerRun,
	tr: Transaction,
	state: EditorState,
): TriggerRun => {
	if (!caretIn(state, run.at)) return { ...run, mode: "closed", typed: false };
	const start = tr.mapping.invert().map(run.at, -1);
	const end = tr.before.resolve(start).end();
	return erasedInside(tr, start, end)
		? { ...run, mode: "closed", typed: true }
		: run;
};

const nextMode = (spec: TriggerSpec, run: TriggerRun, state: EditorState) => {
	if (!run.typed || !opensAt(spec, state, run.at)) return "closed";
	if (run.mode === "open" || !spec.opensClosed) return "open";
	const query = triggerQuery(state, run.at) ?? "";
	return spec.opensClosed(query) ? "open" : "closed";
};

export const opensAt = (spec: TriggerSpec, state: EditorState, at: number) => {
	const query = triggerQuery(state, at);
	return query !== null && spec.allowed(state, at) && spec.accepts(query);
};

const missed = (spec: TriggerSpec, state: EditorState, at: number) => {
	const query = triggerQuery(state, at);
	return query !== null && spec.allowed(state, at) && !spec.accepts(query);
};

export const stepTrigger = (
	spec: TriggerSpec,
	previous: TriggerRun | null,
	tr: Transaction,
	state: EditorState,
	{ focused, event, composed }: TriggerContext,
): TriggerRun | null => {
	const kind = inputKind(tr);
	const mapped = mapRun(spec, previous, tr, state);
	const fresh = newRun(spec, tr, state, kind, {
		composed,
		revive: mapped === null,
	});
	const created =
		fresh !== null && fresh.at !== mapped?.at && spec.allowed(state, fresh.at);
	const kept = created ? fresh : withTyped(mapped, tr, state, kind, composed);
	if (!kept) return null;
	if (event === "dismiss") return { ...kept, mode: "dismissed" };
	const run =
		kept.mode === "dismissed" && spec.eraseEndsDismissal
			? endDismissal(kept, tr, state)
			: kept;
	if (run.mode === "dismissed") return run;
	if (event === "close" || !focused)
		return run.mode === "closed" ? run : { ...run, mode: "closed" };
	if (run === previous && !event && !tr.docChanged && !tr.selectionSet)
		return run;
	if (run.typed && missed(spec, state, run.at))
		return { ...run, mode: "closed", typed: false };
	const mode = nextMode(spec, run, state);
	return mode === run.mode ? run : { ...run, mode };
};
