<script lang="ts">
	import { cn, type WithElementRef } from "../../../utils.js";
	import type { HTMLAttributes } from "svelte/elements";
	import { Kbd } from "../kbd/index.js";

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLSpanElement>> = $props();
</script>

<span
	bind:this={ref}
	data-slot="dropdown-menu-shortcut"
	class={cn(
		"ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground! *:text-muted-foreground!",
		className,
	)}
	{...restProps}
>
	{#if children}<Kbd>{@render children()}</Kbd>{/if}
</span>
