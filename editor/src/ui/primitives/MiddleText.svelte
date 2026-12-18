<script lang="ts">
	import { middleTruncate } from "blog.hloth.dev-shared/src/truncate";
	import * as Tooltip from "../../lib/components/ui/tooltip/index.js";
	import { cn } from "../../lib/utils";
	import { canvasMeasure, fitMiddle } from "./fit-text";
	import { hintDelay } from "./hint-delay";

	type Props = { text: string; max?: number; class?: string };
	const { text, max, class: className }: Props = $props();

	let element = $state<HTMLElement | null>(null);
	let width = $state(0);
	const delay = hintDelay();

	$effect(() => {
		if (!element || max !== undefined) return;
		const observer = new ResizeObserver(([entry]) => {
			width = entry?.contentRect.width ?? 0;
		});
		observer.observe(element);
		return () => observer.disconnect();
	});

	const fitted = (target: HTMLElement) => {
		const measure = canvasMeasure(target);
		return measure ? fitMiddle(text, width, measure) : text;
	};
	const shown = $derived(
		max !== undefined
			? middleTruncate(text, max)
			: element && width > 0
				? fitted(element)
				: text,
	);
	const cut = $derived(shown !== text);
</script>

<Tooltip.Root disabled={!cut} delayDuration={delay} disableHoverableContent>
	<Tooltip.Trigger tabindex={-1}>
		{#snippet child({ props })}
			<span
				{...props}
				bind:this={element}
				aria-describedby={undefined}
				data-slot="middle-text"
				data-cut={cut || undefined}
				class={cn("block min-w-0 truncate", className)}
			>
				<span aria-hidden={cut || undefined}>{shown}</span>{#if cut}<span
						class="sr-only"
					>
						{text}
					</span>{/if}
			</span>
		{/snippet}
	</Tooltip.Trigger>
	<Tooltip.Content
		escapeKeydownBehavior="defer-otherwise-close"
		collisionPadding={12}
		aria-hidden="true"
		class="px-2 py-1 [overflow-wrap:anywhere]"
	>
		{text}
	</Tooltip.Content>
</Tooltip.Root>
