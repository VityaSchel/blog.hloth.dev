<script lang="ts">
	import type { Snippet } from "svelte";
	import { mergeProps } from "bits-ui";
	import { Button } from "../../lib/components/ui/button/index.js";
	import HintTooltip from "../primitives/HintTooltip.svelte";

	type Props = {
		label: string;
		tip: string;
		keys?: string;
		hint?: string;
		overMedia?: boolean;
		open?: boolean;
		ref?: HTMLElement | null;
		class?: string;
		children: Snippet;
		[attribute: string]: unknown;
	};
	let {
		label,
		tip,
		keys,
		hint,
		overMedia = false,
		open = false,
		ref = $bindable(null),
		class: className = "",
		children,
		...rest
	}: Props = $props();
</script>

<HintTooltip label={tip} {keys} {hint} disabled={open}>
	{#snippet child({ props })}
		<Button
			{...mergeProps(props, rest)}
			bind:ref
			variant="ghost"
			size="icon-xs"
			aria-label={label}
			aria-expanded={open}
			data-postkit-gutter-button=""
			data-over-media={overMedia ? "" : undefined}
			class="relative rounded-md text-muted-foreground {className}"
		>
			{@render children()}
		</Button>
	{/snippet}
</HintTooltip>

<style>
	:global(.postkit-chrome [data-postkit-gutter-button]) {
		transition-property: color, background-color, box-shadow;
	}

	:global(.postkit-chrome [data-postkit-gutter-button]::before) {
		content: "";
		position: absolute;
		inset: calc((var(--postkit-grip) - var(--postkit-hit-wide)) / 2 - 1px);
	}

	:global(.postkit-chrome [data-postkit-gutter-button][data-over-media]) {
		background: var(--background);
		box-shadow: 0 0 0 1px var(--border);
	}

	:global(.postkit-chrome [data-postkit-gutter-button]:hover) {
		background: var(--postkit-hover);
		color: var(--postkit-ink);
	}

	:global(.postkit-chrome [data-postkit-gutter-button][data-over-media]:hover) {
		background:
			linear-gradient(var(--postkit-hover), var(--postkit-hover)),
			var(--background);
	}

	:global(.postkit-chrome [data-postkit-gutter-button][aria-expanded="true"]) {
		background: var(--postkit-on);
		color: var(--postkit-ink);
	}

	:global(
		.postkit-chrome
			[data-postkit-gutter-button][data-over-media][aria-expanded="true"]
	) {
		background:
			linear-gradient(var(--postkit-on), var(--postkit-on)), var(--background);
	}

	:global(.postkit-chrome [data-postkit-gutter-button]:focus-visible) {
		border-color: transparent;
		box-shadow: none;
		outline: var(--postkit-focus-width) solid var(--ring);
		outline-offset: var(--postkit-focus-offset);
	}

	:global(
		.postkit-chrome [data-postkit-gutter-button][data-over-media]:focus-visible
	) {
		box-shadow: 0 0 0 1px var(--border);
	}
</style>
