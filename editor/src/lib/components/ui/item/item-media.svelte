<script lang="ts" module>
	import type { VariantProps } from "tailwind-variants";
	import { tv } from "../../../tv.js";

	export const itemMediaVariants = tv({
		base: "flex shrink-0 items-center justify-center text-muted-foreground [&_svg]:pointer-events-none",
		variants: {
			variant: {
				default: "bg-transparent",
				icon: "size-4 [&_svg:not([class*='size-'])]:size-4",
				image:
					"size-8 overflow-hidden rounded-md bg-postkit-hover group-data-[size=xs]/item:size-4 group-data-[size=xs]/item:rounded-sm [&_img]:size-full [&_img]:object-cover [&_video]:size-full [&_video]:object-cover",
			},
		},
		defaultVariants: {
			variant: "default",
		},
	});

	export type ItemMediaVariant = VariantProps<
		typeof itemMediaVariants
	>["variant"];
</script>

<script lang="ts">
	import { cn, type WithElementRef } from "../../../utils.js";
	import type { HTMLAttributes } from "svelte/elements";

	let {
		ref = $bindable(null),
		class: className,
		children,
		variant = "default",
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
		variant?: ItemMediaVariant;
	} = $props();
</script>

<div
	bind:this={ref}
	data-slot="item-media"
	data-variant={variant}
	class={cn(itemMediaVariants({ variant }), className)}
	{...restProps}
>
	{@render children?.()}
</div>
