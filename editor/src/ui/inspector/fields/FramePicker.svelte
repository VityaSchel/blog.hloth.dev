<script lang="ts">
	import PlayIcon from "@lucide/svelte/icons/play";
	import PauseIcon from "@lucide/svelte/icons/pause";
	import ChevronLeftIcon from "@lucide/svelte/icons/chevron-left";
	import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
	import * as Dialog from "../../../lib/components/ui/dialog/index.js";
	import { Button } from "../../../lib/components/ui/button/index.js";
	import { Slider } from "../../../lib/components/ui/slider/index.js";
	import { Spinner } from "../../../lib/components/ui/spinner/index.js";
	import { HintTooltip, Shortcut } from "../../primitives";
	import { platform } from "../../../commands/platform";
	import { fetchFrames } from "../../../media/frame-client";
	import {
		frameText,
		keyStep,
		type FrameStep,
	} from "../../../media/frame-steps";
	import { framePlayer, type PickedFrame } from "./frame-player.svelte";

	type Props = {
		open: boolean;
		slug: string;
		src: string;
		poster: string | null;
		url: string | null;
		onpick: (pick: PickedFrame) => void;
		onreturn: () => void;
	};
	let {
		open = $bindable(false),
		slug,
		src,
		poster,
		url,
		onpick,
		onreturn,
	}: Props = $props();

	const ON_PRIMARY =
		"[&_[data-slot=kbd]]:bg-primary-foreground/15 [&_[data-slot=kbd]]:text-primary-foreground [&_[data-slot=kbd]]:inset-ring-0";
	const player = framePlayer();
	let problem = $state<string | null>(null);
	let slider = $state<HTMLElement | null>(null);

	$effect(() => {
		if (!open) return;
		const controller = new AbortController();
		problem = url ? null : "The video isn't shown in the post yet.";
		player.reset();
		if (url)
			void fetchFrames({ slug, src, poster }, controller.signal).then(
				(list) => {
					if (controller.signal.aborted) return;
					if (list.status === "error") problem = list.message;
					else if (!list.times.length)
						problem = "Postkit couldn't read this video's frames.";
					else player.load(list.times, list.current ?? 0);
				},
			);
		return () => controller.abort();
	});

	const use = async () => {
		const pick = await player.pickShown();
		if (!pick || !open) return;
		onpick(pick);
		open = false;
	};

	const move = (step: FrameStep) => {
		if (step.kind === "apply") void use();
		else if (step.kind === "toggle") void player.toggle();
		else player.move(step);
	};

	const onkeydown = (event: KeyboardEvent) => {
		const step = keyStep(event, platform === "mac");
		if (!step || !player.times) return;
		const onButton =
			event.target instanceof Element && event.target.closest("button");
		if (step.kind === "toggle" && onButton) return;
		event.preventDefault();
		event.stopPropagation();
		move(step);
	};
</script>

{#snippet control(label: string, keys: string, step: FrameStep)}
	<HintTooltip {label} {keys}>
		{#snippet child({ props })}
			<Button
				{...props}
				size="icon-sm"
				variant="outline"
				aria-keyshortcuts={keys}
				disabled={!player.ready}
				onclick={() => move(step)}
			>
				{#if step.kind === "toggle" && player.playing}<PauseIcon />
				{:else if step.kind === "toggle"}<PlayIcon />
				{:else if step.kind === "frame" && step.delta < 0}<ChevronLeftIcon />
				{:else}<ChevronRightIcon />{/if}
			</Button>
		{/snippet}
	</HintTooltip>
{/snippet}

<Dialog.Root bind:open>
	<Dialog.Content
		class="w-[min(960px,calc(100vw_-_2rem))] gap-3 p-4 sm:max-w-none"
		showCloseButton={false}
		onkeydowncapture={onkeydown}
		onOpenAutoFocus={(event) => {
			event.preventDefault();
			slider?.querySelector<HTMLElement>("[role=slider]")?.focus();
		}}
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			onreturn();
		}}
		data-frame-picker
	>
		<Dialog.Header class="gap-1">
			<Dialog.Title>Choose poster frame</Dialog.Title>
			<Dialog.Description>
				← → step one frame, ⇧← ⇧→ one second, Home and End jump to the ends.
			</Dialog.Description>
		</Dialog.Header>
		<div
			class="relative flex justify-center overflow-hidden rounded-lg bg-muted"
		>
			{#if url}
				<video
					bind:this={player.video}
					src={url}
					class="block aspect-video h-auto max-h-[60vh] w-full object-contain data-ready:aspect-auto"
					data-ready={player.ready ? "" : undefined}
					muted
					playsinline
					preload="auto"
					aria-label="Video preview"
					onloadeddata={player.loaded}
					onended={player.ended}
				></video>
			{/if}
			{#if problem}
				<p
					class="absolute inset-0 flex items-center justify-center p-4 text-center text-chrome-sm text-muted-foreground"
					role="alert"
				>
					{problem}
				</p>
			{:else if !player.ready}
				<Spinner class="absolute top-1/2 left-1/2 -translate-1/2" />
			{/if}
		</div>
		<div class="flex items-center gap-2">
			{@render control(player.playing ? "Pause" : "Play", "Space", {
				kind: "toggle",
			})}
			{@render control("Previous frame", "ArrowLeft", {
				kind: "frame",
				delta: -1,
			})}
			{@render control("Next frame", "ArrowRight", { kind: "frame", delta: 1 })}
			<span
				class="ml-auto text-chrome-sm tabular-nums"
				aria-hidden="true"
				data-frame-readout
				data-settled={player.settled ? "" : undefined}
			>
				{player.times ? frameText(player.times, player.index) : ""}
			</span>
		</div>
		<div bind:this={slider} class="px-2 py-1">
			<Slider
				type="single"
				value={player.index}
				min={0}
				max={Math.max(1, (player.times?.length ?? 1) - 1)}
				step={1}
				disabled={!player.ready}
				onValueChange={(value: number) => player.scrub(value)}
				thumbLabel="Frame"
				thumbText={player.times ? frameText(player.times, player.index) : ""}
			/>
		</div>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
			<Button disabled={!player.ready} onclick={use} data-frame-use>
				Use this frame<Shortcut keys="Mod-Enter" class={ON_PRIMARY} />
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
