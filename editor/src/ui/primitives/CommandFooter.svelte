<script lang="ts">
	import type { Snippet } from "svelte";
	import { Kbd } from "../../lib/components/ui/kbd/index.js";
	import { cn } from "../../lib/utils";
	import { droppedHints, type FooterHint } from "./footer-fit";

	type Props = { verb?: string; left?: Snippet; class?: string };
	const { verb, left, class: className }: Props = $props();

	const MIN_LEFT_REM = 3;

	let footer = $state<HTMLElement | null>(null);
	const hints = $state<Record<FooterHint, HTMLElement | null>>({
		navigate: null,
		choose: null,
		close: null,
	});
	const widths = $state<Record<FooterHint, number>>({
		navigate: 0,
		choose: 0,
		close: 0,
	});
	let available = $state(0);
	let gap = $state(0);
	let rem = $state(16);

	const measure = () => {
		if (!footer) return;
		const style = getComputedStyle(footer);
		available =
			footer.clientWidth -
			parseFloat(style.paddingLeft) -
			parseFloat(style.paddingRight);
		gap = parseFloat(style.columnGap) || 0;
		rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
		for (const [hint, element] of Object.entries(hints)) {
			const width = element?.getBoundingClientRect().width ?? 0;
			if (width > 0) widths[hint as FooterHint] = width;
		}
	};

	$effect(() => {
		if (!footer || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(footer);
		for (const element of Object.values(hints))
			if (element) observer.observe(element);
		return () => observer.disconnect();
	});

	const dropped = $derived(
		droppedHints({
			available,
			gap,
			widths,
			minLeft: left ? MIN_LEFT_REM * rem : undefined,
		}),
	);
	const hintClass = (hint: FooterHint) =>
		cn(
			"flex shrink-0 items-center gap-1 whitespace-nowrap",
			dropped.includes(hint) && "hidden",
		);
</script>

<div
	bind:this={footer}
	data-slot="command-footer"
	class={cn(
		"flex h-7 shrink-0 items-center gap-3 overflow-hidden border-t border-border px-2 text-chrome-xs text-muted-foreground",
		className,
	)}
>
	{#if left}
		<span data-slot="command-footer-left" class="min-w-0 flex-1 truncate">
			{@render left()}
		</span>
	{/if}
	<span
		bind:this={hints.navigate}
		data-hint="navigate"
		data-dropped={dropped.includes("navigate") || undefined}
		class={hintClass("navigate")}
	>
		<Kbd>↑↓</Kbd>Navigate
	</span>
	<span bind:this={hints.choose} data-hint="choose" class={hintClass("choose")}>
		<Kbd>{verb ? "↵" : "↓"}</Kbd>{verb ?? "Choose"}
	</span>
	<span
		bind:this={hints.close}
		data-hint="close"
		data-dropped={dropped.includes("close") || undefined}
		class={hintClass("close")}
	>
		<Kbd>Esc</Kbd>Close
	</span>
</div>
