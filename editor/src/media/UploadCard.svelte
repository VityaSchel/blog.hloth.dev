<script lang="ts">
	import { cn } from "../lib/utils";
	import { isSettled } from "./machine";
	import { TILE_RATIO } from "./card";
	import { cardView, lookOf } from "./card-view";
	import {
		cancelUpload,
		chooseAnotherFile,
		retryUpload,
		uploadOf,
	} from "./uploads.svelte";
	import { ACCEPT, pickFile } from "./client";
	import { openDetails } from "../feedback/details.svelte";
	import CardThumb from "./CardThumb.svelte";
	import CardStage from "./CardStage.svelte";
	import CardAlert from "./CardAlert.svelte";
	import { Provider as TooltipProvider } from "../lib/components/ui/tooltip/index.js";

	type Props = {
		id: string;
		layout?: "block" | "tile";
		ondismiss: () => void;
	};
	const { id, layout = "block", ondismiss }: Props = $props();

	const stageId = $props.id();
	const upload = $derived(uploadOf(id));
	let now = $state(Date.now());
	let root = $state<HTMLElement | null>(null);

	$effect(() => {
		if (!upload || isSettled(upload.state)) return;
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	const view = $derived(
		upload ? cardView(upload, Math.max(0, now - upload.since)) : null,
	);
	const shape = $derived(
		upload ? lookOf(layout, upload.size, upload.name) : null,
	);
	const ratio = $derived(
		upload?.size ? upload.size.width / upload.size.height : TILE_RATIO,
	);
	const focusable = $derived(view?.focusable ? { tabindex: 0 } : {});
	const overlay = $derived(
		shape?.look !== "row" && !(view?.alert && layout === "block"),
	);

	$effect(() => {
		if (layout === "tile")
			root?.parentElement?.style.setProperty("--aspect-ratio", String(ratio));
	});

	const retry = () => retryUpload(id);
	const cancel = () => cancelUpload(id, ondismiss);
	const choose = async () => {
		const file = await pickFile(ACCEPT.media);
		if (file) chooseAnotherFile(id, file);
	};
	const details = () => {
		if (view?.alert)
			openDetails({ title: view.alert.title, log: view.alert.log });
	};
	const frame = $derived(
		shape?.look === "sized" && overlay && shape.box
			? `width: min(100%, ${shape.box.width}px); aspect-ratio: ${shape.box.ratio}`
			: shape?.look === "tile"
				? `width: min(var(--content-width, 680px), calc(500px * ${ratio})); aspect-ratio: ${ratio}`
				: undefined,
	);
</script>

{#snippet body()}
	{#if view && upload}
		{#if view.alert}
			<CardAlert
				name={upload.name}
				alert={view.alert}
				failed={view.tone === "failed"}
				{stageId}
				onretry={retry}
				onchoose={choose}
				onremove={ondismiss}
				ondetails={details}
			/>
		{:else}
			<CardStage
				name={upload.name}
				{view}
				{stageId}
				oncancel={cancel}
				onretry={retry}
			/>
		{/if}
	{/if}
{/snippet}

{#if upload && view && shape}
	<TooltipProvider delayDuration={400}>
		<div
			bind:this={root}
			role="region"
			aria-label="Upload {upload.name}"
			aria-busy={view.busy}
			aria-describedby={stageId}
			{...focusable}
			data-upload-phase={upload.state.phase}
			data-upload-look={overlay ? shape.look : "row"}
			style={frame}
			class={cn(
				"postkit-upload-card relative rounded-lg border border-input bg-background font-[family-name:var(--font-text)] text-postkit-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
				layout === "block" && "my-4",
				view.tone === "failed" && "border-destructive bg-destructive-tint",
				view.tone === "slow" && "border-postkit-warning",
				overlay ? "overflow-hidden" : "flex items-center gap-3 px-3",
				!overlay && (view.alert ? "py-3" : "h-[72px]"),
				shape.look === "sized" && overlay && "mx-auto",
			)}
		>
			{#if overlay}
				{#if upload.preview}
					<img
						src={upload.preview}
						alt=""
						aria-hidden="true"
						class="absolute inset-0 size-full object-cover opacity-50"
					/>
				{/if}
				<div
					class="absolute inset-x-0 bottom-0 flex items-center gap-3 bg-popover/92 p-3"
				>
					{@render body()}
				</div>
			{:else}
				<CardThumb preview={upload.preview} tone={view.tone} />
				{@render body()}
			{/if}
		</div>
	</TooltipProvider>
{/if}
