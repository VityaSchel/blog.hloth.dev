<script lang="ts">
	import { Dialog as SheetPrimitive } from "bits-ui";
	import { cn } from "../../../utils.js";

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: SheetPrimitive.OverlayProps = $props();
</script>

<SheetPrimitive.Overlay
	bind:ref
	data-slot="sheet-overlay"
	class={cn(
		"fixed inset-0 z-(--postkit-z-dialog) bg-postkit-overlay duration-(--postkit-motion-slow) data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0",
		className,
	)}
	{...restProps}
/>
