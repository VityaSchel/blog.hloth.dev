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
	data-slot="item-title"
	class={cn(
		"min-w-0 truncate text-chrome-sm text-postkit-ink group-data-[size=xs]/item:text-chrome-xs",
		className,
	)}
	{...restProps}
>
	{@render children?.()}
</div>
