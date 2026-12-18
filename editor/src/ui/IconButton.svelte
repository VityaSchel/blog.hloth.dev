<script lang="ts">
	import type { ComponentProps, Snippet } from "svelte";
	import { mergeProps } from "bits-ui";
	import { Button } from "../lib/components/ui/button/index.js";
	import * as Tooltip from "../lib/components/ui/tooltip/index.js";
	import { cn } from "../lib/utils";

	type Props = ComponentProps<typeof Button> & {
		label: string;
		shortcut?: string;
		side?: "top" | "bottom" | "left" | "right";
		hint?: boolean;
		trigger?: Snippet<[Record<string, unknown>]>;
	};
	const {
		label,
		shortcut,
		side = "top",
		hint = true,
		trigger,
		children,
		class: className,
		...rest
	}: Props = $props();
</script>

<Tooltip.Root disabled={!hint}>
	<Tooltip.Trigger>
		{#snippet child({ props })}
			{#if trigger}
				{@render trigger({
					...props,
					"aria-label": label,
					onmousedown: (event: MouseEvent) => event.preventDefault(),
				})}
			{:else}
				<Button
					{...mergeProps(rest, props)}
					variant={rest.variant ?? "ghost"}
					size={rest.size ?? "icon"}
					aria-label={label}
					class={cn("rounded-md", className)}
				>
					{@render children?.()}
				</Button>
			{/if}
		{/snippet}
	</Tooltip.Trigger>
	<Tooltip.Content {side} sideOffset={6} class="px-2 py-1">
		<span>{label}</span>
		{#if shortcut}<span class="opacity-60">{shortcut}</span>{/if}
	</Tooltip.Content>
</Tooltip.Root>
