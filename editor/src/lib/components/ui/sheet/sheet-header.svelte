<script lang="ts">
	import { cn, type WithElementRef } from "../../../utils.js";
	import type { HTMLAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> = $props();
</script>

<div
	bind:this={ref}
	data-slot="sheet-header"
	class={cn(
		"flex min-h-12 shrink-0 items-center gap-2 border-b border-border px-3",
		className,
	)}
	{...restProps}
>
	{@render children?.()}
</div>
