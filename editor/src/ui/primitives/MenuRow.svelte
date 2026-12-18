<script lang="ts">
	import type { Component } from "svelte";
	import CheckIcon from "@lucide/svelte/icons/check";
	import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
	import DotIcon from "@lucide/svelte/icons/dot";
	import type { Scope } from "../../commands/types";
	import { cn } from "../../lib/utils";
	import Shortcut from "./Shortcut.svelte";
	import Trigger from "./Trigger.svelte";
	import { triggerSpeech } from "./trigger";

	type Indicator = "check" | "dot" | "reserve" | "none";
	type Props = {
		label: string;
		icon?: Component;
		description?: string;
		command?: string;
		scope?: Scope;
		trigger?: string;
		value?: string;
		indicator?: Indicator;
		submenu?: boolean;
		destructive?: boolean;
		class?: string;
	};
	const {
		label,
		icon: Icon,
		description,
		command,
		scope,
		trigger,
		value,
		indicator = "none",
		submenu = false,
		destructive = false,
		class: className,
	}: Props = $props();
</script>

<span
	data-slot="menu-row"
	data-lines={description ? 2 : 1}
	data-destructive={destructive || undefined}
	class={cn(
		"flex min-w-0 flex-1 items-center gap-2 text-chrome-sm",
		destructive &&
			"text-destructive in-aria-disabled:text-popover-foreground in-data-disabled:text-popover-foreground",
		className,
	)}
>
	{#if indicator !== "none"}
		<span
			data-slot="menu-row-indicator"
			class="flex size-4 shrink-0 items-center justify-center"
		>
			{#if indicator === "check"}<CheckIcon
				/>{:else if indicator === "dot"}<DotIcon
					class="size-4 fill-current"
				/>{/if}
		</span>
	{/if}
	{#if Icon}<Icon />{/if}
	<span class="flex min-w-0 flex-1 flex-col">
		<span class="truncate">{label}</span>
		{#if description}
			<span class="truncate text-chrome-xs text-muted-foreground!">
				{description}
			</span>
		{/if}
		{#if trigger}<span class="sr-only">{triggerSpeech(trigger)}</span>{/if}
	</span>
	{#if trigger || command || value || submenu}
		<span
			data-slot="menu-row-trailing"
			class="ms-2 flex shrink-0 items-center gap-2 text-muted-foreground! **:text-muted-foreground!"
		>
			{#if trigger}<Trigger text={trigger} />{/if}
			<Shortcut {command} {scope} />
			{#if value}<span data-slot="menu-row-value" class="text-chrome-xs">
					{value}
				</span>{/if}
			{#if submenu}<ChevronRightIcon
					data-slot="menu-row-chevron"
					class="size-3"
				/>{/if}
		</span>
	{/if}
</span>
