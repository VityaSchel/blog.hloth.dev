import { closeHistory } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import type { EditorState, Transaction } from "prosemirror-state";
import { Mapping } from "prosemirror-transform";
import type { EditorView } from "prosemirror-view";

export type HistoryHost = Pick<EditorView, "state" | "dispatch">;

export type FieldClock = {
	set: (run: () => void, ms: number) => unknown;
	clear: (handle: unknown) => void;
};

export type FieldDraftOptions = {
	read: () => string;
	commit: (value: string, host: HistoryHost | undefined) => void;
	validate?: (value: string) => string | null;
	complete?: (value: string) => boolean;
	commitOn?: "pause" | "complete";
	debounce?: number;
	history?: () => HistoryHost | undefined;
	write?: (value: string) => void;
	clock?: FieldClock;
};

type Session = { base: string; first: Transaction | null; doc: Node | null };

const systemClock: FieldClock = {
	set: (run, ms) => setTimeout(run, ms),
	clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const live = new Set<FieldDraft>();

export const flushDrafts = () => {
	for (const draft of [...live]) draft.flush();
};

export const liveDrafts = () => live.size;

export const singleLine = (text: string) => text.replace(/\r\n?|\n/g, " ");

const appendTo = (state: EditorState, tr: Transaction, first: Transaction) => {
	const next = state.tr;
	for (const step of tr.steps) next.step(step);
	if (tr.selectionSet)
		next.setSelection(tr.selection.map(next.doc, new Mapping()));
	return next.setMeta("appendedTransaction", first);
};

export class FieldDraft {
	value = $state("");
	error = $state<string | null>(null);
	focused = $state(false);
	#options: FieldDraftOptions;
	#clock: FieldClock;
	#session: Session | null = null;
	#timer: unknown = null;
	#seen: string;

	constructor(options: FieldDraftOptions) {
		this.#options = options;
		this.#clock = options.clock ?? systemClock;
		this.value = options.read();
		this.#seen = this.value;
	}

	get dirty() {
		return this.#session !== null && this.value !== this.#session.base;
	}

	get pending() {
		return this.#timer !== null;
	}

	focus() {
		if (this.focused) return;
		this.focused = true;
		this.#session = this.#open(this.#options.read());
		live.add(this);
	}

	input(next: string) {
		this.value = next;
		if (this.error !== null) this.error = this.#check(next);
		this.#cancel();
		this.#timer = this.#clock.set(() => this.#pause(), this.#debounce);
	}

	flush() {
		this.#cancel();
		if (this.#check(this.value) !== null) return false;
		this.#commit();
		return true;
	}

	escape(): { left: boolean } {
		const untouched = this.value === this.#options.read();
		if (untouched) this.#cancel();
		const valid = untouched || this.flush();
		this.error = valid ? null : this.#check(this.value);
		return { left: valid };
	}

	blur() {
		if (!this.focused) return;
		const valid = this.flush();
		this.error = valid ? null : this.#check(this.value);
		this.focused = false;
		this.#end();
	}

	sync() {
		const read = this.#options.read();
		if (read === this.#seen) return;
		this.#seen = read;
		if (read === this.value) return;
		if (this.focused && this.dirty) {
			this.#session = this.#open(read);
			return;
		}
		this.value = read;
		this.error = null;
		this.#options.write?.(read);
		if (this.focused) this.#session = this.#open(read);
	}

	dispose() {
		this.blur();
		this.#cancel();
		live.delete(this);
	}

	get #debounce() {
		return this.#options.debounce ?? 300;
	}

	#open(base: string): Session {
		return { base, first: null, doc: null };
	}

	#check(value: string) {
		return this.#options.validate?.(value) ?? null;
	}

	#cancel() {
		if (this.#timer === null) return;
		this.#clock.clear(this.#timer);
		this.#timer = null;
	}

	#pause() {
		this.#timer = null;
		const { value } = this;
		if (this.#check(value) !== null) return;
		if (
			this.#options.commitOn === "complete" &&
			!this.#options.complete?.(value)
		)
			return;
		this.#commit();
	}

	#commit() {
		if (this.value === this.#options.read()) return;
		const host = this.#options.history?.();
		this.#seen = this.value;
		this.#options.commit(this.value, host && this.#fold(host));
	}

	#fold(host: HistoryHost): HistoryHost {
		const session = (this.#session ??= this.#open(this.#options.read()));
		if (session.doc && host.state.doc !== session.doc) session.first = null;
		return {
			get state() {
				return host.state;
			},
			dispatch: (tr) => {
				const sent = session.first
					? appendTo(host.state, tr, session.first)
					: closeHistory(tr);
				host.dispatch(sent);
				session.first ??= sent;
				session.doc = host.state.doc;
			},
		};
	}

	#end() {
		const committed = this.#session?.first;
		this.#session = null;
		live.delete(this);
		const host = committed && this.#options.history?.();
		if (host) host.dispatch(closeHistory(host.state.tr));
	}
}

export const createFieldDraft = (options: FieldDraftOptions) =>
	new FieldDraft(options);
