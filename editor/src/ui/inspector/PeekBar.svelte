<script lang="ts">
	import type { Component, Snippet } from "svelte";
	import { Button } from "../../lib/components/ui/button/index.js";
	import { Kbd } from "../../lib/components/ui/kbd/index.js";
	import MiddleText from "../primitives/MiddleText.svelte";
	import { cn } from "../../lib/utils";

	type Props = {
		icon?: Component<{ class?: string; "aria-hidden"?: "true" }>;
		label: string;
		instance?: string | null;
		titleId: string;
		split?: Snippet;
		status?: Snippet;
		ref?: HTMLElement | null;
		class?: string;
		onexpand: () => void;
		onkeydown?: (event: KeyboardEvent) => void;
	};
	let {
		icon: Icon,
		label,
		instance = null,
		titleId,
		split,
		status,
		ref = $bindable(null),
		class: className,
		onexpand,
		onkeydown,
	}: Props = $props();

	const CONTROLS = "button, a[href], input, [role=button]";

	const onControl = (event: Event) =>
		event.target instanceof Element && Boolean(event.target.closest(CONTROLS));

	const barEvents = (bar: HTMLElement) => {
		const onmousedown = (event: MouseEvent) => {
			if (!onControl(event)) event.preventDefault();
		};
		const onclick = (event: MouseEvent) => {
			if (!onControl(event)) onexpand();
		};
		const keydown = (event: KeyboardEvent) => onkeydown?.(event);
		bar.addEventListener("mousedown", onmousedown);
		bar.addEventListener("click", onclick);
		bar.addEventListener("keydown", keydown);
		return () => {
			bar.removeEventListener("mousedown", onmousedown);
			bar.removeEventListener("click", onclick);
			bar.removeEventListener("keydown", keydown);
		};
	};
</script>

<section
	bind:this={ref}
	data-postkit-peek
	data-focus-region="inspector"
	aria-labelledby={titleId}
	class={cn(
		"fixed inset-x-0 bottom-0 z-(--postkit-z-panel) flex h-10 cursor-default items-center gap-2 rounded-t-xl bg-popover pr-2 pl-3 text-chrome-sm text-postkit-ink shadow-(--postkit-elevation) ring-1 ring-border",
		className,
	)}
	{@attach barEvents}
>
	{#if Icon}
		<Icon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
	{/if}
	<h2 id={titleId} class="flex min-w-0 flex-1 items-baseline gap-1 font-medium">
		<span class="shrink-0">{label}</span>
		{#if instance}
			<span class="shrink-0 text-muted-foreground" aria-hidden="true">·</span>
			<MiddleText text={instance} class="min-w-0 flex-1 font-normal" />
		{/if}
	</h2>
	<Button
		variant="outline"
		size="xs"
		aria-keyshortcuts="Enter"
		data-peek-settings
		onclick={onexpand}
	>
		Settings
		<Kbd class="h-4 min-w-4 bg-transparent px-0.5">↵</Kbd>
	</Button>
	{@render split?.()}
	{@render status?.()}
</section>
