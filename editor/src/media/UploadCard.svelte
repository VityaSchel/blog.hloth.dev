<script lang="ts">
	import XIcon from "@lucide/svelte/icons/x";
	import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";
	import ImageIcon from "@lucide/svelte/icons/image";
	import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
	import { Button } from "../lib/components/ui/button/index.js";
	import { Progress } from "../lib/components/ui/progress/index.js";
	import { cn } from "../lib/utils";
	import { canRetry, isSettled, isStalled, isWorking } from "./machine";
	import { percentOf, statusText } from "./card";
	import { cancelUpload, retryUpload, uploadOf } from "./uploads.svelte";
	import { errorCause } from "./error-causes";
	import { openDetails } from "../feedback/details.svelte";

	type Props = {
		id: string;
		layout?: "block" | "tile";
		ondismiss: () => void;
	};
	const { id, layout = "block", ondismiss }: Props = $props();

	const upload = $derived(uploadOf(id));
	const state = $derived(upload?.state);
	const percent = $derived(state ? percentOf(state) : null);
	const text = $derived(state ? statusText(state) : "");
	const failed = $derived(state?.phase === "failed");
	const cause = $derived(
		state?.phase === "failed" && upload ? errorCause(state, upload.name) : null,
	);
	const log = $derived(
		state?.phase === "failed"
			? [...new Set([state.message, state.detail])].filter(Boolean).join("\n\n")
			: "",
	);
	const tile = $derived(layout === "tile");
</script>

{#snippet actions(name: string)}
	{#if state && (failed || state.phase === "canceled")}
		{#if !failed && canRetry(state)}
			<Button size="sm" variant="outline" onclick={() => retryUpload(id)}>
				<RotateCcwIcon />Retry
			</Button>
		{/if}
		<Button
			size="icon-sm"
			variant="ghost"
			aria-label="Dismiss {name}"
			title="Dismiss"
			onclick={ondismiss}
		>
			<XIcon />
		</Button>
	{:else if state && !isSettled(state)}
		{#if isStalled(state)}
			<Button size="sm" variant="outline" onclick={() => retryUpload(id)}>
				<RotateCcwIcon />Retry
			</Button>
		{/if}
		<Button
			size="icon-sm"
			variant="ghost"
			aria-label="Cancel upload of {name}"
			title="Cancel upload"
			disabled={state.phase === "canceling"}
			onclick={() => cancelUpload(id, ondismiss)}
		>
			<XIcon />
		</Button>
	{/if}
{/snippet}

{#if upload && state}
	<div
		role="group"
		aria-label="Upload {upload.name}"
		data-upload-phase={state.phase}
		class={cn(
			"postkit-upload-card flex gap-3 rounded-xl border border-border bg-popover p-3 text-[color:var(--postkit-ink)] shadow-xs",
			"font-[family-name:var(--font-text)] text-sm leading-snug",
			tile ? "h-[220px] w-[min(300px,70cqw)] flex-col" : "my-4 items-center",
			failed && "border-destructive/60",
		)}
	>
		<span
			aria-hidden="true"
			class={cn(
				"flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted bg-cover bg-center text-muted-foreground",
				tile ? "min-h-0 w-full flex-1" : "size-12",
			)}
			style={upload.preview && !failed
				? `background-image: url(${upload.preview})`
				: ""}
		>
			{#if failed}
				<CircleAlertIcon class="size-5 text-destructive" />
			{:else if !upload.preview}
				<ImageIcon class="size-5" />
			{/if}
		</span>
		<span
			class={cn(
				"flex min-w-0 flex-col justify-center gap-1.5",
				tile ? "flex-none" : "flex-1",
			)}
		>
			<span class="flex min-h-7 items-center gap-2">
				<span
					class={cn(
						"min-w-0 flex-1 font-medium",
						cause ? "[overflow-wrap:anywhere]" : "truncate",
					)}
					title={upload.name}
					data-upload-title>{cause?.title ?? upload.name}</span
				>
				{#if percent !== null && !isSettled(state)}
					<span class="shrink-0 text-xs text-muted-foreground tabular-nums"
						>{percent}%</span
					>
				{/if}
				{#if tile}{@render actions(upload.name)}{/if}
			</span>
			{#if !isSettled(state)}
				<Progress
					value={percent ?? 15}
					max={100}
					aria-label="Upload progress for {upload.name}"
					aria-valuetext={text}
					data-working={isWorking(state) ? "" : undefined}
					class={cn(
						(percent === null || isWorking(state)) &&
							"motion-safe:animate-pulse",
					)}
				/>
			{/if}
			<span
				class={cn(
					"text-xs [overflow-wrap:anywhere]",
					!failed && "line-clamp-2",
					failed ? "text-destructive" : "text-muted-foreground",
				)}
				title={cause ? undefined : text}
				aria-live="polite"
				data-upload-status>{cause?.cause ?? text}</span
			>
			{#if cause && state}
				<span class="flex flex-wrap gap-1.5">
					{#if canRetry(state)}
						<Button size="sm" variant="outline" onclick={() => retryUpload(id)}>
							<RotateCcwIcon />Retry
						</Button>
					{/if}
					{#if log}
						<Button
							size="sm"
							variant="ghost"
							onclick={() => openDetails({ title: cause.title, log })}
							>Details</Button
						>
					{/if}
				</span>
			{/if}
		</span>
		{#if !tile}
			<span class="flex shrink-0 gap-1">{@render actions(upload.name)}</span>
		{/if}
	</div>
{/if}
