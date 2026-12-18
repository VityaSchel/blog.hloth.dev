import { untrack } from "svelte";
import {
	createFieldDraft,
	singleLine,
	type FieldClock,
	type HistoryHost,
} from "./field-draft.svelte";
import { bindFieldKeys, type EnterMode } from "./field-keys";

export type TextControlProps = {
	id: string;
	label: string;
	value: string;
	description?: string;
	placeholder?: string;
	disabled?: boolean;
	validate?: (value: string) => string | null;
	commitOn?: "pause" | "complete";
	complete?: (value: string) => boolean;
	history?: () => HistoryHost | undefined;
	oncommit: (value: string, host: HistoryHost | undefined) => void;
	onnext?: () => void;
	onfocus?: () => void;
	onblur?: () => void;
	clock?: FieldClock;
	debounce?: number;
	class?: string;
};

type Control = HTMLInputElement | HTMLTextAreaElement;

export const fieldControl = (
	props: () => TextControlProps & { enter: EnterMode },
	element: () => Control | null,
) => {
	const initial = untrack(props);
	const draft = createFieldDraft({
		read: () => props().value,
		commit: (value, host) => props().oncommit(value, host),
		validate: (value) => props().validate?.(value) ?? null,
		complete: (value) => props().complete?.(value) ?? true,
		commitOn: initial.commitOn,
		debounce: initial.debounce,
		history: () => props().history?.(),
		clock: initial.clock,
		write: (value) => {
			const control = element();
			if (control && control.value !== value) control.value = value;
		},
	});
	const value = $derived(props().value);
	$effect(() => {
		void value;
		untrack(() => draft.sync());
	});
	$effect(() => {
		const control = element();
		if (!control) return;
		control.value = untrack(() => draft.value);
		return bindFieldKeys(control, draft, () => {
			const { enter, onnext } = props();
			return { enter, onnext };
		});
	});
	$effect(() => () => draft.dispose());
	const flatten = (value: string) =>
		props().enter === "next" ? singleLine(value) : value;
	return {
		draft,
		onfocus: () => {
			props().onfocus?.();
			draft.focus();
		},
		onblur: () => {
			draft.blur();
			props().onblur?.();
		},
		oninput: (event: Event) =>
			draft.input(flatten((event.currentTarget as Control).value)),
	};
};
