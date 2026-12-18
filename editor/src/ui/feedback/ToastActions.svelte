<script lang="ts">
	import { Button } from "../../lib/components/ui/button/index.js";

	type Action = { label: string; run: () => void };
	type Props = { actions?: Action[] };
	const { actions = [] }: Props = $props();

	const RING = "focus-visible:ring-2 focus-visible:ring-ring";
	const slug = (label: string) => label.toLowerCase().replace(/\s+/g, "-");
</script>

<div
	data-postkit-toast-actions
	class="flex min-w-0 basis-full flex-wrap gap-1.5"
>
	{#each actions as action, index (action.label)}
		<Button
			size="xs"
			variant={index ? "ghost" : "outline"}
			tabindex={0}
			class={RING}
			data-toast-action={slug(action.label)}
			onclick={action.run}
		>
			{action.label}
		</Button>
	{/each}
</div>
