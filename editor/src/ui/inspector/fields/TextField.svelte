<script lang="ts">
	import * as Field from "../../../lib/components/ui/field/index.js";
	import { Input } from "../../../lib/components/ui/input/index.js";
	import { cn } from "../../../lib/utils.js";
	import FieldNote from "./FieldNote.svelte";
	import { fieldControl, type TextControlProps } from "./field-control.svelte";

	const props: TextControlProps = $props();
	let element = $state<HTMLInputElement | null>(null);
	const control = fieldControl(
		() => ({ ...props, enter: "next" }),
		() => element,
	);
	const { draft } = control;
	const noteId = $derived(`${props.id}-note`);
	const noted = $derived(
		Boolean(draft.error || props.description) || undefined,
	);
</script>

<Field.Field
	class={cn("postkit-field gap-1.5", props.class)}
	data-field="text"
	data-invalid={Boolean(draft.error) || undefined}
>
	<Field.Label for={props.id} class="postkit-field-label">
		{props.label}
	</Field.Label>
	<Input
		bind:ref={element}
		id={props.id}
		data-field-control
		autocomplete="off"
		spellcheck="false"
		placeholder={props.placeholder}
		disabled={props.disabled}
		aria-invalid={Boolean(draft.error) || undefined}
		aria-describedby={noted && noteId}
		class="h-8 px-3 text-sm text-postkit-ink focus-ring aria-invalid:focus-visible:border-destructive"
		onfocus={control.onfocus}
		onblur={control.onblur}
		oninput={control.oninput}
	/>
	<FieldNote id={noteId} error={draft.error} description={props.description} />
</Field.Field>
