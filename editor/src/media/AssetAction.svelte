<script lang="ts">
	import RefreshCwIcon from "@lucide/svelte/icons/refresh-cw";
	import XIcon from "@lucide/svelte/icons/x";
	import { Button } from "../lib/components/ui/button/index.js";
	import HintTooltip from "../ui/primitives/HintTooltip.svelte";
	import { cn } from "../lib/utils";

	type Props = {
		action: "choose" | "replace" | "cancel";
		disabled?: boolean;
		onclick: () => void;
	};
	let { action, disabled = false, onclick }: Props = $props();

	const LABELS = {
		choose: "Choose file…",
		replace: "Replace",
		cancel: "Cancel",
	} as const;
	const label = $derived(LABELS[action]);
	const variant = $derived(
		action === "choose" ? "default" : action === "cancel" ? "ghost" : "outline",
	);
</script>

<Button
	size="xs"
	{variant}
	class={cn(
		action === "cancel" ? "w-[76px]" : "min-w-[76px]",
		action !== "choose" && "hidden @[20rem]/asset:inline-flex",
	)}
	tabindex={0}
	{disabled}
	{onclick}
>
	{label}
</Button>
{#if action !== "choose"}
	<HintTooltip label={action === "cancel" ? "Cancel upload" : label}>
		{#snippet child({ props })}
			<Button
				{...props}
				size="icon"
				{variant}
				class="@[20rem]/asset:hidden"
				aria-label={action === "cancel" ? "Cancel upload" : label}
				tabindex={0}
				{disabled}
				{onclick}
			>
				{#if action === "cancel"}<XIcon />{:else}<RefreshCwIcon />{/if}
			</Button>
		{/snippet}
	</HintTooltip>
{/if}
