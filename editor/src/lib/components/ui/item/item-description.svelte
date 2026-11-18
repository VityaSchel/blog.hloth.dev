<script lang="ts">
	import { cn, type WithElementRef } from "../../../utils.js";
	import type { HTMLAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		class: className,
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLParagraphElement>> = $props();
</script>

<p
	bind:this={ref}
	data-slot="item-description"
	class={cn(
		"min-w-0 truncate text-left text-chrome-xs text-muted-foreground [&>a]:underline [&>a]:underline-offset-4",
		className,
	)}
	{...restProps}
>
	{@render children?.()}
</p>
