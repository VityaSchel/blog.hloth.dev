<script lang="ts">
	import * as Alert from "../lib/components/ui/alert/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import { NOT_SAVED_NOTE } from "./card";
	import type { CardView } from "./card-view";

	type Props = {
		name: string;
		alert: NonNullable<CardView["alert"]>;
		failed: boolean;
		stageId: string;
		onretry: () => void;
		onchoose: () => void;
		onremove: () => void;
		ondetails: () => void;
	};
	const {
		name,
		alert,
		failed,
		stageId,
		onretry,
		onchoose,
		onremove,
		ondetails,
	}: Props = $props();
</script>

<Alert.Root
	role="group"
	aria-label={alert.title}
	class="min-w-0 flex-1 border-0 bg-transparent p-0 text-postkit-ink"
	data-upload-alert
>
	<Alert.Title class="[overflow-wrap:anywhere]">
		<span class="block text-chrome-sm font-medium" data-upload-title>
			{alert.title}
		</span>
	</Alert.Title>
	<Alert.Description class="flex flex-col gap-1">
		<span
			id={stageId}
			data-upload-status
			class="text-chrome-xs [overflow-wrap:anywhere] {failed
				? 'text-destructive'
				: 'text-postkit-warning'}"
		>
			{alert.cause}
		</span>
		{#if failed}
			<span class="text-chrome-xs text-muted-foreground">{NOT_SAVED_NOTE}</span>
		{/if}
		<span class="mt-1 flex flex-wrap gap-1.5">
			{#if alert.retryable}
				<Button size="xs" variant="outline" tabindex={0} onclick={onretry}>
					Retry
				</Button>
			{/if}
			{#if failed}
				<Button size="xs" variant="ghost" tabindex={0} onclick={onchoose}>
					Choose another file
				</Button>
			{/if}
			<Button
				size="xs"
				variant="ghost"
				tabindex={0}
				aria-label="{failed ? 'Remove' : 'Dismiss'} {name}"
				onclick={onremove}
			>
				{failed ? "Remove" : "Dismiss"}
			</Button>
			{#if alert.log}
				<Button size="xs" variant="ghost" tabindex={0} onclick={ondetails}>
					Details
				</Button>
			{/if}
		</span>
	</Alert.Description>
</Alert.Root>
