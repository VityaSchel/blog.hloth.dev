<script lang="ts" module>
	import type { VariantProps } from "tailwind-variants";
	import { tv } from "../../../tv.js";

	export const itemVariants = tv({
		base: "group/item flex w-full items-center rounded-md border border-transparent text-chrome-sm text-postkit-ink outline-none focus-ring data-dragging:bg-postkit-block-selected [a]:hover:bg-postkit-hover",
		variants: {
			variant: {
				default: "",
				outline: "border-input",
				muted: "bg-postkit-hover",
			},
			size: {
				default: "min-h-11 gap-2 px-2 py-1",
				sm: "min-h-8 gap-2 px-2",
				xs: "min-h-6 gap-1 px-2 text-chrome-xs",
			},
			interactive: {
				true: "cursor-default hover:bg-postkit-hover aria-selected:bg-postkit-hover data-highlighted:bg-postkit-hover",
				false: "",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
			interactive: false,
		},
	});

	export type ItemSize = VariantProps<typeof itemVariants>["size"];
	export type ItemVariant = VariantProps<typeof itemVariants>["variant"];
</script>

<script lang="ts">
	import { cn, type WithElementRef } from "../../../utils.js";
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		class: className,
		child,
		variant,
		size,
		interactive,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
		child?: Snippet<[{ props: Record<string, unknown> }]>;
		variant?: ItemVariant;
		size?: ItemSize;
		interactive?: boolean;
	} = $props();

	const mergedProps = $derived({
		class: cn(itemVariants({ variant, size, interactive }), className),
		"data-slot": "item",
		"data-variant": variant,
		"data-size": size,
		...restProps,
	});
</script>

{#if child}
	{@render child({ props: mergedProps })}
{:else}
	<div bind:this={ref} {...mergedProps}>
		{@render mergedProps.children?.()}
	</div>
{/if}
