<script lang="ts">
	import ImagePlusIcon from "@lucide/svelte/icons/image-plus";
	import FilmIcon from "@lucide/svelte/icons/film";
	import * as Item from "../../../lib/components/ui/item/index.js";
	import { Badge } from "../../../lib/components/ui/badge/index.js";
	import { Progress } from "../../../lib/components/ui/progress/index.js";
	import MiddleText from "../../primitives/MiddleText.svelte";
	import AssetAlert from "../../../media/AssetAlert.svelte";
	import AssetAdvanced from "../../../media/AssetAdvanced.svelte";
	import AssetAction from "../../../media/AssetAction.svelte";
	import Self from "./AssetItem.svelte";
	import { cn } from "../../../lib/utils";
	import {
		dropHint,
		elapsedText,
		type AssetCompanion,
		type AssetDrag,
		type AssetFailure,
		type AssetStage,
	} from "../../../media/asset-view";

	type Props = {
		labelId?: string;
		label?: string;
		accept?: "image" | "video";
		name?: string | null;
		meta?: string;
		note?: string | null;
		thumbnail?: string | null;
		hdr?: string | null;
		stage?: AssetStage | null;
		failure?: AssetFailure | null;
		dragover?: AssetDrag;
		detailsOpen?: boolean;
		companion?: AssetCompanion | null;
		advancedOpen?: boolean;
		class?: string;
		onchoose?: () => void;
		oncancel?: () => void;
		onretry?: () => void;
		ondismiss?: () => void;
	};
	let {
		labelId,
		label,
		accept = "image",
		name = null,
		meta = "",
		note = null,
		thumbnail = null,
		hdr = null,
		stage = null,
		failure = null,
		dragover = null,
		detailsOpen = $bindable(false),
		companion = null,
		advancedOpen = $bindable(false),
		class: className,
		onchoose,
		oncancel,
		onretry,
		ondismiss,
	}: Props = $props();

	const empty = $derived(!name && !stage);
	const kind = $derived(accept === "video" ? "Video" : "Image");
	const elapsed = $derived(elapsedText(stage));
	const description = $derived(dropHint(dragover, empty, accept));
	const descriptionId = $derived(labelId ? `${labelId}-hint` : undefined);
</script>

<div
	class={cn("@container/asset flex w-full min-w-0 flex-col gap-1.5", className)}
	role="group"
	aria-labelledby={labelId}
	aria-label={labelId ? undefined : label}
	aria-describedby={descriptionId}
	data-asset-field
	data-asset-state={failure
		? "failed"
		: stage
			? "busy"
			: empty
				? "empty"
				: "filled"}
	data-dragover={dragover ?? undefined}
>
	<Item.Root
		variant="outline"
		class={cn(
			"relative bg-transparent",
			(empty || dragover) && "border-dashed",
			dragover === "valid" && "border-ring bg-postkit-block-preview",
			dragover === "invalid" && "border-destructive",
			stage && "pt-0.5 pb-2",
		)}
	>
		<Item.Media variant="image" aria-hidden="true">
			{#if thumbnail}
				<img src={thumbnail} alt="" />
			{:else if accept === "video"}
				<FilmIcon class="size-5" />
			{:else}
				<ImagePlusIcon class="size-5" />
			{/if}
		</Item.Media>
		<Item.Content class="min-w-0 gap-0">
			{#if name}
				<MiddleText text={name} class="text-chrome-sm" />
			{:else}
				<span class="text-chrome-sm text-muted-foreground">
					{stage ? "Uploading" : `No ${kind.toLowerCase()} yet`}
				</span>
			{/if}
			{#if stage}
				<span
					class="truncate text-chrome-xs text-muted-foreground tabular-nums"
					data-asset-stage
				>
					{stage.label}{elapsed}
				</span>
			{:else if note || meta || hdr}
				<span
					class="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-chrome-xs text-muted-foreground"
				>
					<span class="flex max-w-full min-w-0 tabular-nums" data-asset-meta>
						{#if note}<span
								class="max-w-full shrink-0"
								data-asset-note
								data-unclipped
							>
								{note}
							</span>{/if}<span
							class="flex h-4 min-w-0 flex-auto flex-wrap overflow-hidden"
						>
							<span class="h-4 w-0"></span><span
								class="min-w-0 grow basis-8 truncate whitespace-pre"
								data-asset-facts
							>
								{note && meta ? ` · ${meta}` : meta}
							</span>
						</span>
					</span>
					{#if hdr}<Badge
							variant="secondary"
							class="h-4 shrink-0 px-1.5 text-chrome-xs text-foreground"
							data-postkit-hdr
							data-unclipped
						>
							{hdr}
						</Badge>{/if}
				</span>
			{/if}
		</Item.Content>
		<Item.Actions>
			<AssetAction
				action={stage ? "cancel" : empty ? "choose" : "replace"}
				disabled={stage ? !oncancel : false}
				onclick={() => (stage ? oncancel?.() : onchoose?.())}
			/>
		</Item.Actions>
		{#if stage}
			<Progress
				value={stage.percent ?? 15}
				max={100}
				aria-label="{kind} upload"
				aria-valuetext={stage.label}
				class={cn(
					"absolute inset-x-2 bottom-1 w-auto",
					stage.percent === null && "motion-safe:animate-pulse",
				)}
			/>
		{/if}
	</Item.Root>
	<span
		id={descriptionId}
		class={cn(
			"px-0.5 text-chrome-xs text-muted-foreground",
			dragover === "invalid" && "text-destructive",
		)}
	>
		{description}
	</span>
	{#if failure}
		<AssetAlert {failure} bind:detailsOpen {onchoose} {onretry} {ondismiss} />
	{/if}
	{#if companion}
		<AssetAdvanced bind:open={advancedOpen} note={companion.note}>
			<Self
				label={companion.label}
				accept="video"
				name={companion.name}
				meta={companion.meta}
				onchoose={companion.onchoose}
			/>
		</AssetAdvanced>
	{/if}
</div>
