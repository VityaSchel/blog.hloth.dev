<script lang="ts">
	import { Button } from "../lib/components/ui/button/index.js";
	import { Spinner } from "../lib/components/ui/spinner/index.js";
	import HintTooltip from "../ui/primitives/HintTooltip.svelte";
	import MiddleText from "../ui/primitives/MiddleText.svelte";
	import CardProgress from "./CardProgress.svelte";
	import type { CardView } from "./card-view";

	type Props = {
		name: string;
		view: CardView;
		stageId: string;
		oncancel: () => void;
		onretry: () => void;
	};
	const { name, view, stageId, oncancel, onretry }: Props = $props();
</script>

<span class="flex min-w-0 flex-1 flex-col gap-1">
	<span class="flex h-5 min-w-0 items-center" data-upload-title>
		<MiddleText text={name} class="min-w-0 flex-1 text-chrome-sm font-medium" />
	</span>
	<span
		id={stageId}
		data-upload-status
		class="text-chrome-xs tabular-nums {view.tone === 'stalled'
			? 'min-h-4 text-pretty text-postkit-warning'
			: 'h-4 truncate text-muted-foreground'}"
	>
		{view.stage}
	</span>
	<CardProgress
		{name}
		stage={view.stage}
		percent={view.percent}
		segment={view.segment}
		dim={view.tone === "canceling"}
	/>
</span>
<span class="flex shrink-0 items-center gap-1">
	{#if view.tone === "stalled"}
		<Button size="xs" variant="outline" tabindex={0} onclick={onretry}>
			Retry
		</Button>
	{/if}
	{#if view.cancel === "spinner"}
		<span class="flex h-6 w-[60px] items-center justify-center">
			<Spinner role="img" aria-label="Canceling" class="size-4" />
		</span>
	{:else if view.cancel === "almost-done"}
		<HintTooltip label="Cancel upload of {name}" reason="Almost done">
			{#snippet child({ props })}
				<Button
					{...props}
					size="xs"
					variant="ghost"
					tabindex={0}
					aria-disabled="true"
					class="w-[60px] text-muted-foreground opacity-50"
				>
					Cancel
				</Button>
			{/snippet}
		</HintTooltip>
	{:else if view.cancel === "enabled"}
		<Button
			size="xs"
			variant="ghost"
			tabindex={0}
			aria-label="Cancel upload of {name}"
			class="w-[60px] text-muted-foreground hover:text-postkit-ink"
			onclick={oncancel}
		>
			Cancel
		</Button>
	{/if}
</span>
