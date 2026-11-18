import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Platform } from "blog.hloth.dev-shared/src/shortcut-format";
import { entryFor, matchesShortcut, type KeyInput } from "./match";
import { platform as detected } from "./platform";
import { entriesIn, entryById, registry } from "./registry";
import { keysOn, type CommandEntry, type Scope } from "./types";

export const requireEntry = (id: string, entries = registry) => {
	const entry = entryById(id, entries);
	if (!entry) throw new Error(`No command with the id "${id}"`);
	return entry;
};

const allowed = (entry: CommandEntry, state: EditorState) =>
	Boolean(entry.run) && entry.enabled?.(state) !== false;

export const canRunEntry = (
	id: string,
	state: EditorState,
	entries = registry,
) => {
	const entry = requireEntry(id, entries);
	return allowed(entry, state) && entry.run!(state);
};

export const runEntry = (id: string, view: EditorView, entries = registry) => {
	const entry = requireEntry(id, entries);
	return (
		allowed(entry, view.state) && entry.run!(view.state, view.dispatch, view)
	);
};

export const matchesEntry = (
	event: KeyInput,
	id: string,
	platform: Platform = detected,
	entries = registry,
) =>
	keysOn(requireEntry(id, entries), platform).some((keys) =>
		matchesShortcut(event, keys, platform),
	);

export const runKeyIn = (
	scope: Scope,
	event: KeyInput & Pick<KeyboardEvent, "preventDefault">,
	view: EditorView,
	platform: Platform = detected,
	entries = registry,
) => {
	const entry = entryFor(event, entriesIn(scope, entries), platform);
	if (!entry || !runEntry(entry.id, view, entries)) return false;
	event.preventDefault();
	return true;
};
