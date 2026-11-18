<script lang="ts">
	import * as Field from "../../../lib/components/ui/field/index.js";
	import { Textarea } from "../../../lib/components/ui/textarea/index.js";
	import { cn } from "../../../lib/utils.js";
	import FieldNote from "./FieldNote.svelte";
	import { fieldControl, type TextControlProps } from "./field-control.svelte";

	type Props = TextControlProps & {
		multiline?: boolean;
		emptyWarning?: string;
	};
	const props: Props = $props();
	let element = $state<HTMLTextAreaElement | null>(null);
	const control = fieldControl(
		() => ({ ...props, enter: props.multiline ? "newline" : "next" }),
		() => element,
	);
	const { draft } = control;
	const noteId = $derived(`${props.id}-note`);
	const warning = $derived(
		props.emptyWarning && !draft.value.trim() ? props.emptyWarning : undefined,
	);
	const noted = $derived(
		Boolean(draft.error || warning || props.description) || undefined,
	);
</script>

<Field.Field
	class={cn("postkit-field gap-1.5", props.class)}
	data-field="prose"
	data-invalid={Boolean(draft.error) || undefined}
>
	<Field.Label for={props.id} class="postkit-field-label">
		{props.label}
	</Field.Label>
	<Textarea
		bind:ref={element}
		id={props.id}
		data-field-control
		rows={2}
		spellcheck="true"
		placeholder={props.placeholder}
		disabled={props.disabled}
		aria-invalid={Boolean(draft.error) || undefined}
		aria-describedby={noted && noteId}
		class="max-h-[calc(8lh+14px)] min-h-[calc(2lh+14px)] resize-none overflow-y-auto px-3 py-1.5 text-sm text-postkit-ink focus-ring aria-invalid:focus-visible:border-destructive"
		onfocus={control.onfocus}
		onblur={control.onblur}
		oninput={control.oninput}
	/>
	<FieldNote
		id={noteId}
		error={draft.error}
		{warning}
		description={props.description}
	/>
</Field.Field>
