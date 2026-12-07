<script lang="ts">
	import type { Component, Snippet } from "svelte";
	import ChevronLeft from "@lucide/svelte/icons/chevron-left";
	import X from "@lucide/svelte/icons/x";
	import ToolButton from "../primitives/ToolButton.svelte";
	import MiddleText from "../primitives/MiddleText.svelte";

	type HeaderBack = { label: string; onback: () => void };

	type Props = {
		icon?: Component<{ class?: string; "aria-hidden"?: "true" }>;
		label: string;
		instance?: string | null;
		titleId: string;
		form: "side" | "sheet";
		back?: HeaderBack | null;
		controls?: Snippet;
		split?: Snippet;
		status?: Snippet;
		closeHint?: string;
		onclose: () => void;
	};
	const {
		icon: Icon,
		label,
		instance = null,
		titleId,
		form,
		back = null,
		controls,
		split,
		status,
		closeHint,
		onclose,
	}: Props = $props();
</script>

<header
	data-slot="inspector-header"
	class="flex h-12 shrink-0 items-center gap-2 border-b border-border pr-2 pl-3"
>
	{#if back}
		<ToolButton
			label={back.label}
			keys="Escape"
			icon={ChevronLeft}
			size="icon-xs"
			side={form === "side" ? "left" : "top"}
			class="-ml-1"
			onclick={back.onback}
		/>
	{:else if Icon}
		<Icon class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
	{/if}
	<h2
		id={titleId}
		class="flex min-w-0 flex-1 items-baseline gap-1 text-chrome-sm font-semibold"
	>
		<span class="shrink-0">{label}</span>
		{#if instance}
			<span
				class="shrink-0 font-normal text-muted-foreground"
				aria-hidden="true"
			>
				·
			</span>
			<MiddleText text={instance} class="min-w-0 flex-1 font-normal" />
		{/if}
	</h2>
	{@render controls?.()}
	{@render split?.()}
	{#if form === "sheet"}
		{@render status?.()}
	{/if}
	<ToolButton
		command="panel.close"
		scope="panel"
		hint={closeHint}
		icon={X}
		side={form === "side" ? "left" : "top"}
		onclick={onclose}
	/>
</header>
