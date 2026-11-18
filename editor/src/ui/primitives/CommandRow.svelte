<script lang="ts">
	import type { Component } from "svelte";
	import type { Scope } from "../../commands/types";
	import { cn } from "../../lib/utils";
	import Shortcut from "./Shortcut.svelte";
	import Trigger from "./Trigger.svelte";
	import { triggerSpeech } from "./trigger";

	type Props = {
		label: string;
		icon?: Component;
		description?: string;
		command?: string;
		scope?: Scope;
		trigger?: string;
		class?: string;
	};
	const {
		label,
		icon: Icon,
		description,
		command,
		scope,
		trigger,
		class: className,
	}: Props = $props();
</script>

<span
	data-slot="command-row"
	data-lines={description ? 2 : 1}
	class={cn("flex min-w-0 flex-1 items-center gap-2 text-chrome-sm", className)}
>
	{#if Icon}<Icon />{/if}
	<span class="flex min-w-0 flex-1 flex-col">
		<span class="truncate">{label}</span>
		{#if description}
			<span
				class="flex min-w-0 items-center gap-1 text-chrome-xs text-muted-foreground"
			>
				<span class="truncate">{description}</span>
				{#if trigger}
					<span aria-hidden="true">·</span>
					<Trigger text={trigger} />
				{/if}
			</span>
		{/if}
		{#if trigger}<span class="sr-only">{triggerSpeech(trigger)}</span>{/if}
	</span>
	{#if trigger && !description}<Trigger text={trigger} class="ms-2" />{/if}
	<Shortcut {command} {scope} class="ms-2" />
</span>
