<script lang="ts">
	import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
	import XIcon from "@lucide/svelte/icons/x";
	import * as DropdownMenu from "../../lib/components/ui/dropdown-menu/index.js";
	import { Spinner } from "../../lib/components/ui/spinner/index.js";
	import MiddleText from "../primitives/MiddleText.svelte";
	import MenuRow from "../primitives/MenuRow.svelte";
	import CardThumb from "../../media/CardThumb.svelte";
	import CardProgress from "../../media/CardProgress.svelte";
	import { cn } from "../../lib/utils";
	import type { UploadAction, UploadRow } from "./carousel-uploads";

	type Props = {
		upload: UploadRow;
		onaction: (action: UploadAction) => void;
	};
	const { upload, onaction }: Props = $props();

	const failed = $derived(Boolean(upload.view.alert));
	const ICON =
		"flex size-8 items-center justify-center rounded-md text-muted-foreground focus-ring hover:bg-postkit-hover hover:text-postkit-ink";
</script>

<div
	role="row"
	data-carousel-upload={upload.id}
	data-upload-tone={upload.view.tone}
	class="relative flex h-11 items-center gap-1 rounded-md pr-1"
>
	<span aria-hidden="true" class="w-5 shrink-0"></span>
	<div role="gridcell" class="flex min-w-0 flex-1 items-center gap-2 px-1">
		<span
			class="flex size-8 shrink-0 overflow-hidden rounded-md [&>span]:size-8"
		>
			<CardThumb preview={upload.preview} tone={upload.view.tone} />
		</span>
		<span class="flex min-w-0 flex-1 flex-col gap-0.5">
			<MiddleText
				text={upload.name}
				class="text-chrome-sm leading-5 text-postkit-ink"
			/>
			{#if failed}
				<span
					role="alert"
					class="truncate text-chrome-xs leading-4 text-destructive"
				>
					{upload.view.alert?.title}
				</span>
			{:else}
				<span class="flex h-4 min-w-0 items-center gap-2">
					<span class="w-12 shrink-0">
						<CardProgress
							name={upload.name}
							stage={upload.view.stage}
							percent={upload.view.percent}
							segment={upload.view.segment}
							dim={upload.view.tone === "canceling"}
						/>
					</span>
					<span
						aria-hidden="true"
						data-upload-status
						class={cn(
							"min-w-0 truncate text-chrome-xs leading-4 tabular-nums",
							upload.view.tone === "stalled"
								? "text-postkit-warning"
								: "text-muted-foreground",
						)}
					>
						{upload.view.stage}
					</span>
				</span>
				<span role="status" class="sr-only">{upload.view.stage}</span>
			{/if}
		</span>
	</div>
	<div role="gridcell" class="flex shrink-0">
		{#if failed}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger aria-label="{upload.name} actions" class={ICON}>
					<EllipsisIcon class="size-4" />
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="min-w-44">
					{#if upload.view.retry && upload.view.alert?.retryable}
						<DropdownMenu.Item onSelect={() => onaction("retry")}>
							<MenuRow label="Retry" />
						</DropdownMenu.Item>
					{/if}
					<DropdownMenu.Item onSelect={() => onaction("choose")}>
						<MenuRow label="Choose another file" />
					</DropdownMenu.Item>
					<DropdownMenu.Item onSelect={() => onaction("details")}>
						<MenuRow label="Details" />
					</DropdownMenu.Item>
					<DropdownMenu.Separator />
					<DropdownMenu.Item
						variant="destructive"
						onSelect={() => onaction("cancel")}
					>
						<MenuRow label="Remove" destructive />
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{:else if upload.view.cancel === "spinner"}
			<span class="flex size-8 items-center justify-center">
				<Spinner role="img" aria-label="Canceling" class="size-4" />
			</span>
		{:else if upload.view.cancel === "enabled"}
			<button
				type="button"
				aria-label="Cancel upload of {upload.name}"
				class={ICON}
				onclick={() => onaction("cancel")}
			>
				<XIcon class="size-4" />
			</button>
		{:else}
			<span aria-hidden="true" class="size-8"></span>
		{/if}
	</div>
</div>
