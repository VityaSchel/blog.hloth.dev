<script lang="ts">
	import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
	import XIcon from "@lucide/svelte/icons/x";
	import * as Alert from "../lib/components/ui/alert/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import { ScrollArea } from "../lib/components/ui/scroll-area/index.js";
	import type { AssetFailure } from "./asset-view";

	type Props = {
		failure: AssetFailure;
		detailsOpen?: boolean;
		onchoose?: () => void;
		onretry?: () => void;
		ondismiss?: () => void;
	};
	let {
		failure,
		detailsOpen = $bindable(false),
		onchoose,
		onretry,
		ondismiss,
	}: Props = $props();

	const logId = $props.id();
</script>

<Alert.Root
	variant="destructive"
	role="alert"
	class="pr-8 [overflow-wrap:anywhere]"
	data-asset-alert
>
	<CircleAlertIcon />
	<Alert.Title class="font-medium">{failure.title}</Alert.Title>
	<Alert.Description class="flex flex-col gap-2">
		<span>{failure.cause}</span>
		<span class="flex flex-wrap gap-1.5">
			{#if failure.retryable}
				<Button
					size="xs"
					variant="outline"
					tabindex={0}
					onclick={() => onretry?.()}
				>
					Retry
				</Button>
			{/if}
			<Button
				size="xs"
				variant="outline"
				tabindex={0}
				onclick={() => onchoose?.()}
			>
				Choose another file
			</Button>
			{#if failure.log}
				<Button
					size="xs"
					variant="ghost"
					tabindex={0}
					aria-expanded={detailsOpen}
					aria-controls={logId}
					onclick={() => (detailsOpen = !detailsOpen)}
				>
					Details
				</Button>
			{/if}
		</span>
		{#if detailsOpen && failure.log}
			<ScrollArea
				id={logId}
				class="max-h-60 rounded-md border border-border bg-background"
			>
				<pre
					class="p-2 font-mono text-chrome-xs [overflow-wrap:anywhere] whitespace-pre-wrap text-postkit-ink">{failure.log}</pre>
			</ScrollArea>
		{/if}
	</Alert.Description>
	{#if ondismiss}
		<Button
			size="icon-xs"
			variant="ghost"
			class="absolute top-1.5 right-1.5"
			aria-label="Dismiss"
			tabindex={0}
			onclick={() => ondismiss?.()}
		>
			<XIcon />
		</Button>
	{/if}
</Alert.Root>
