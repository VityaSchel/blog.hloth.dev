<script lang="ts">
	import type { Snippet } from "svelte";
	import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
	import * as Collapsible from "../lib/components/ui/collapsible/index.js";
	import { Button } from "../lib/components/ui/button/index.js";

	type Props = { open?: boolean; note: string; children: Snippet };
	let { open = $bindable(false), note, children }: Props = $props();
</script>

<Collapsible.Root bind:open class="flex flex-col gap-1.5">
	<Collapsible.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				size="xs"
				variant="ghost"
				tabindex={0}
				class="self-start text-muted-foreground"
			>
				<ChevronRightIcon
					class="transition-transform motion-reduce:transition-none {open
						? 'rotate-90'
						: ''}"
				/>Advanced
			</Button>
		{/snippet}
	</Collapsible.Trigger>
	<Collapsible.Content class="flex flex-col gap-1.5">
		{@render children()}
		<span class="px-0.5 text-chrome-xs text-muted-foreground">{note}</span>
	</Collapsible.Content>
</Collapsible.Root>
