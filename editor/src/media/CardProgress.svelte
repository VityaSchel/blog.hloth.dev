<script lang="ts">
	import { Progress } from "../lib/components/ui/progress/index.js";
	import { cn } from "../lib/utils";
	import type { Segment } from "./card";

	type Props = {
		name: string;
		stage: string;
		percent: number | null;
		segment: Segment | null;
		dim?: boolean;
	};
	const { name, stage, percent, segment, dim = false }: Props = $props();
</script>

<span class={cn("relative block h-1 w-full", dim && "opacity-50")}>
	<Progress
		value={percent}
		max={100}
		aria-label="Upload progress for {name}"
		aria-valuetext={stage}
		class={cn(
			"h-1 rounded-sm bg-postkit-hover [&>[data-slot=progress-indicator]]:bg-ring",
			percent === null && "motion-safe:animate-pulse",
		)}
	/>
	{#if segment}
		<span
			aria-hidden="true"
			data-upload-segment
			class="upload-segment absolute inset-y-0 rounded-sm"
			style="left: {segment.from}%; width: {segment.to - segment.from}%"
		></span>
	{/if}
</span>

<style>
	.upload-segment {
		background-image: repeating-linear-gradient(
			-45deg,
			color-mix(in oklab, var(--ring) 40%, transparent) 0 4px,
			transparent 4px 8px
		);
		background-size: 11.3px 100%;
		opacity: 0.5;
	}
	@media (prefers-reduced-motion: no-preference) {
		.upload-segment {
			opacity: 1;
			animation: upload-sweep 1.5s linear infinite;
		}
	}
	@keyframes upload-sweep {
		to {
			background-position: 11.3px 0;
		}
	}
</style>
