<script lang="ts">
	import { DropdownMenu as DropdownMenuPrimitive } from "bits-ui";
	import { cn } from "../../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		inset,
		variant = "default",
		disabled = false,
		focusableWhenDisabled = false,
		onSelect,
		children,
		...restProps
	}: DropdownMenuPrimitive.ItemProps & {
		inset?: boolean;
		variant?: "default" | "destructive";
		focusableWhenDisabled?: boolean;
	} = $props();

	const explained = $derived(disabled && focusableWhenDisabled);
	const select = (event: Event) => {
		if (explained) event.preventDefault();
		else onSelect?.(event);
	};
</script>

<DropdownMenuPrimitive.Item
	bind:ref
	data-slot="dropdown-menu-item"
	data-inset={inset}
	data-variant={variant}
	disabled={disabled && !focusableWhenDisabled}
	onSelect={select}
	class={cn(
		"group/dropdown-menu-item relative flex h-8 cursor-default items-center gap-2 rounded-md px-2 py-1 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground has-data-[lines=2]:h-11 aria-disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 data-inset:pl-7 data-[inset]:pl-8 data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive aria-disabled:data-[variant=destructive]:text-popover-foreground aria-disabled:data-[variant=destructive]:focus:bg-accent aria-disabled:data-[variant=destructive]:focus:text-popover-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive aria-disabled:data-[variant=destructive]:*:[svg]:text-popover-foreground",
		className,
	)}
	{...restProps}
>
	{#snippet child({ props })}
		<div {...props} {...explained && { "aria-disabled": "true" as const }}>
			{@render children?.()}
		</div>
	{/snippet}
</DropdownMenuPrimitive.Item>
