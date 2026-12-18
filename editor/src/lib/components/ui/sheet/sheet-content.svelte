<script lang="ts" module>
	export type Side = "top" | "right" | "bottom" | "left";
</script>

<script lang="ts">
	import { Dialog as SheetPrimitive } from "bits-ui";
	import XIcon from "@lucide/svelte/icons/x";
	import { Button } from "../button/index.js";
	import { cn, type WithoutChildrenOrChild } from "../../../utils.js";
	import SheetOverlay from "./sheet-overlay.svelte";
	import SheetPortal from "./sheet-portal.svelte";
	import { sheetContentClass } from "./sheet-variants.js";
	import type { Snippet } from "svelte";
	import type { ComponentProps } from "svelte";

	let {
		ref = $bindable(null),
		class: className,
		side = "bottom",
		modal = false,
		showCloseButton = false,
		portalProps,
		onOpenAutoFocus,
		onCloseAutoFocus,
		children,
		...restProps
	}: WithoutChildrenOrChild<SheetPrimitive.ContentProps> & {
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof SheetPortal>>;
		side?: Side;
		modal?: boolean;
		showCloseButton?: boolean;
		children: Snippet;
	} = $props();

	const keepFocus =
		(handler: ((event: Event) => void) | undefined) => (event: Event) => {
			handler?.(event);
			if (!modal) event.preventDefault();
		};
</script>

<SheetPortal {...portalProps}>
	{#if modal}
		<SheetOverlay />
	{/if}
	<SheetPrimitive.Content
		bind:ref
		trapFocus={modal}
		preventScroll={modal}
		interactOutsideBehavior={modal ? "close" : "ignore"}
		onOpenAutoFocus={keepFocus(onOpenAutoFocus)}
		onCloseAutoFocus={keepFocus(onCloseAutoFocus)}
		{...restProps}
	>
		{#snippet child({ props })}
			<div
				{...props}
				data-slot="sheet-content"
				data-side={side}
				data-modal={modal}
				aria-modal={modal ? "true" : "false"}
				class={cn(sheetContentClass({ side, modal }), className)}
			>
				{@render children?.()}
				{#if showCloseButton}
					<SheetPrimitive.Close data-slot="sheet-close">
						{#snippet child({ props: closeProps })}
							<Button
								variant="ghost"
								class="absolute top-3 right-3"
								size="icon-xs"
								{...closeProps}
							>
								<XIcon />
								<span class="sr-only">Close</span>
							</Button>
						{/snippet}
					</SheetPrimitive.Close>
				{/if}
			</div>
		{/snippet}
	</SheetPrimitive.Content>
</SheetPortal>
