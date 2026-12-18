<script lang="ts">
	import { Kbd } from "../../lib/components/ui/kbd/index.js";

	const { query }: { query: string } = $props();
</script>

<div
	data-slot="palette-empty"
	class="flex h-16 flex-col items-center justify-center gap-1 px-2 text-center"
>
	<p class="max-w-full truncate text-chrome-sm">No blocks match “{query}”</p>
	<p
		class="flex items-center gap-1 text-chrome-xs text-muted-foreground"
		aria-hidden="true"
	>
		<Kbd>⌫</Kbd> to edit · <Kbd>Esc</Kbd> to close
	</p>
</div>
