<script lang="ts">
	import { cn } from "../../lib/utils";
	import { statusSource } from "./status-context";

	const status = statusSource();
</script>

{#if status?.visible}
	<span
		data-slot="inline-status"
		aria-live="polite"
		class={cn(
			"inline-flex h-6 shrink-0 items-center rounded-md px-2 text-xs whitespace-nowrap text-postkit-ink ring-1 ring-border",
			status.quiet && "text-muted-foreground",
		)}
	>
		{status.label}
	</span>
{/if}
