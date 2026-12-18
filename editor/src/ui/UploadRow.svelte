<script lang="ts">
	import XIcon from "@lucide/svelte/icons/x";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import { Button } from "../lib/components/ui/button/index.js";
	import { Progress } from "../lib/components/ui/progress/index.js";
	import IconButton from "./IconButton.svelte";
	import HintText from "./HintText.svelte";
	import {
		cancelUpload,
		retryUpload,
		type Upload,
	} from "../media/uploads.svelte";
	import {
		canRetry,
		isSettled,
		isWorking,
		percentOf,
		statusText,
	} from "../media/machine";

	type Props = { upload: Upload };
	const { upload }: Props = $props();

	const active = $derived(!isSettled(upload.state));
	const percent = $derived(percentOf(upload.state));
</script>

<span
	class="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/40 p-2"
	data-asset-upload={upload.state.phase}
>
	<span class="flex items-center gap-2">
		<HintText
			hint={upload.name}
			class="min-w-0 flex-1 truncate text-xs font-medium"
		>
			{upload.name}
		</HintText>
		{#if active && percent !== null}
			<span
				class="shrink-0 text-xs text-muted-foreground tabular-nums"
				data-asset-percent
			>
				{percent}%
			</span>
		{/if}
		{#if canRetry(upload.state)}
			<Button
				size="xs"
				variant="outline"
				onclick={() => retryUpload(upload.id)}
			>
				<RotateCcwIcon />Retry
			</Button>
		{/if}
		{#if active}
			<IconButton
				size="icon-xs"
				label="Cancel upload of {upload.name}"
				onclick={() => cancelUpload(upload.id)}
			>
				<XIcon />
			</IconButton>
		{/if}
	</span>
	{#if active}
		<Progress
			value={percent ?? 15}
			max={100}
			aria-label="Upload progress for {upload.name}"
			data-working={isWorking(upload.state) ? "" : undefined}
			class={percent === null || isWorking(upload.state)
				? "motion-safe:animate-pulse"
				: ""}
		/>
	{/if}
	<HintText
		class="line-clamp-3 text-xs [overflow-wrap:anywhere] {upload.state.phase ===
		'failed'
			? 'text-destructive'
			: 'text-muted-foreground'}"
		role={upload.state.phase === "failed" ? "alert" : undefined}
		hint={upload.state.phase === "failed"
			? (upload.state.detail ?? upload.state.message)
			: undefined}
	>
		{statusText(upload.state)}
	</HintText>
</span>
