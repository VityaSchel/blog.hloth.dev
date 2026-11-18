<script lang="ts" module>
	import type { VariantProps } from "tailwind-variants";
	import { tv } from "../../../tv.js";

	export const toggleVariants = tv({
		base: "group/toggle inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-chrome-sm font-medium whitespace-nowrap text-postkit-ink outline-none select-none hover:bg-postkit-hover focus-ring aria-pressed:bg-postkit-on aria-pressed:inset-ring aria-pressed:inset-ring-ring data-[state=on]:bg-postkit-on data-[state=on]:inset-ring data-[state=on]:inset-ring-ring disabled:opacity-50 disabled:hover:bg-transparent aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
		variants: {
			variant: {
				default: "bg-transparent",
				outline: "border border-input bg-transparent",
			},
			size: {
				default: "h-8 min-w-8 px-3",
				icon: "size-8 min-w-8 px-0",
				xs: "h-6 min-w-6 gap-1 px-2 text-chrome-xs [&_svg:not([class*='size-'])]:size-3",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	});

	export type ToggleVariant = VariantProps<typeof toggleVariants>["variant"];
	export type ToggleSize = VariantProps<typeof toggleVariants>["size"];
	export type ToggleVariants = VariantProps<typeof toggleVariants>;
</script>

<script lang="ts">
	import { Toggle as TogglePrimitive } from "bits-ui";
	import { cn } from "../../../utils.js";

	let {
		ref = $bindable(null),
		pressed = $bindable(false),
		class: className,
		size = "default",
		variant = "default",
		...restProps
	}: TogglePrimitive.RootProps & {
		variant?: ToggleVariant;
		size?: ToggleSize;
	} = $props();
</script>

<TogglePrimitive.Root
	bind:ref
	bind:pressed
	data-slot="toggle"
	class={cn(toggleVariants({ variant, size }), className)}
	{...restProps}
/>
