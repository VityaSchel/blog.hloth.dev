<script lang="ts">
	import SearchIcon from "@lucide/svelte/icons/search";
	import { cn } from "../../lib/utils";

	type Props = { query: string; above?: boolean; class?: string };
	const { query, above = false, class: className }: Props = $props();
</script>

<div
	data-slot="query-chip"
	aria-hidden="true"
	class={cn(
		"flex h-8 shrink-0 items-center gap-2 rounded-md border border-input bg-background px-2 text-chrome-sm",
		className,
	)}
>
	<SearchIcon class="size-4 shrink-0 text-muted-foreground" />
	{#if above}<span class="text-chrome-xs text-muted-foreground">
			Above
		</span>{/if}
	<span class="min-w-0 truncate whitespace-pre">
		<span class="text-muted-foreground">/</span>{query}
	</span>
</div>
