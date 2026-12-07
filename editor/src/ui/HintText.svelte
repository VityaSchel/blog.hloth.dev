<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";
	import * as Tooltip from "../lib/components/ui/tooltip/index.js";

	type Props = HTMLAttributes<HTMLSpanElement> & {
		hint: string | undefined;
		children: Snippet;
	};
	const { hint, children, ...rest }: Props = $props();
</script>

{#if hint}
	<Tooltip.Root>
		<Tooltip.Trigger>
			{#snippet child({ props })}
				<span {...rest} {...props}>{@render children()}</span>
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Content
			side="bottom"
			sideOffset={6}
			escapeKeydownBehavior="defer-otherwise-close"
			class="max-w-xs px-2 py-1 [overflow-wrap:anywhere] whitespace-pre-wrap"
		>
			{hint}
		</Tooltip.Content>
	</Tooltip.Root>
{:else}
	<span {...rest}>{@render children()}</span>
{/if}
