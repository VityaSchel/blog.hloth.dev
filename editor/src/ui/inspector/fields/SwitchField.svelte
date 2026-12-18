<script lang="ts">
	import { Switch as SwitchPrimitive } from "bits-ui";
	import { cn } from "../../../lib/utils.js";

	type Props = {
		id: string;
		label: string;
		checked: boolean;
		description?: string;
		disabled?: boolean;
		onchange: (next: boolean) => void;
		class?: string;
	};
	const {
		id,
		label,
		checked,
		description,
		disabled = false,
		onchange,
		class: className,
	}: Props = $props();
	const labelId = $derived(`${id}-label`);
	const noteId = $derived(`${id}-note`);
</script>

<SwitchPrimitive.Root
	{id}
	{checked}
	{disabled}
	tabindex={0}
	data-field="switch"
	data-field-control
	aria-labelledby={labelId}
	aria-describedby={description ? noteId : undefined}
	onCheckedChange={onchange}
	class={cn(
		"postkit-field is-inline group/switch flex min-h-8 w-full shrink-0 cursor-default items-start justify-between gap-3 rounded-md px-2 py-1.5 text-left focus-ring hover:bg-accent data-disabled:opacity-50",
		className,
	)}
>
	<span class="flex min-w-0 flex-col gap-0.5">
		<span id={labelId} class="postkit-field-label">{label}</span>
		{#if description}
			<span id={noteId} class="text-chrome-xs text-muted-foreground">
				{description}
			</span>
		{/if}
	</span>
	<span aria-hidden="true" class="flex h-5 shrink-0 items-center">
		<span
			class="inline-flex h-4.5 w-8 items-center rounded-full bg-input-strong px-0.5 transition-colors group-data-[state=checked]/switch:bg-primary"
		>
			<SwitchPrimitive.Thumb
				class="pointer-events-none block size-3.5 rounded-full bg-popover transition-transform data-[state=checked]:translate-x-3.5"
			/>
		</span>
	</span>
</SwitchPrimitive.Root>
