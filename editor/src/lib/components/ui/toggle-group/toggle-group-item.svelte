<script lang="ts">
	import { ToggleGroup as ToggleGroupPrimitive } from "bits-ui";
	import { type ToggleVariants, toggleVariants } from "../toggle/index.js";
	import { cn } from "../../../utils.js";
	import { getToggleGroupCtx } from "./toggle-group.svelte";

	let {
		ref = $bindable(null),
		value = $bindable(),
		class: className,
		size,
		variant,
		...restProps
	}: ToggleGroupPrimitive.ItemProps & ToggleVariants = $props();

	const ctx = getToggleGroupCtx();
</script>

<ToggleGroupPrimitive.Item
	bind:ref
	data-slot="toggle-group-item"
	data-variant={ctx.variant || variant}
	data-size={ctx.size || size}
	data-spacing={ctx.spacing}
	class={cn(
		"shrink-0 group-data-[spacing=0]/toggle-group:rounded-none focus-visible:z-(--postkit-z-content) group-data-horizontal/toggle-group:data-[spacing=0]:first-of-type:rounded-l-md group-data-vertical/toggle-group:data-[spacing=0]:first-of-type:rounded-t-md group-data-horizontal/toggle-group:data-[spacing=0]:last-of-type:rounded-r-md group-data-vertical/toggle-group:data-[spacing=0]:last-of-type:rounded-b-md group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0 group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:first-of-type:border-l group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:first-of-type:border-t",
		toggleVariants({
			variant: ctx.variant || variant,
			size: ctx.size || size,
		}),
		className,
	)}
	{value}
	{...restProps}
/>
