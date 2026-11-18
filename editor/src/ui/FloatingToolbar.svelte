<script lang="ts">
	import type { Snippet } from "svelte";
	import { Popover as PopoverPrimitive, Toolbar } from "bits-ui";
	import PopoverContent from "../lib/components/ui/popover/popover-content.svelte";
	import { menuSurface } from "../lib/geometry";
	import { frameMeasurable, type Rect } from "../chrome/geometry";
	import { pinnedPadding } from "../chrome/menu-placement";

	type Props = {
		label: string;
		anchor: Rect;
		frame: () => Element | null | undefined;
		side?: "top" | "bottom";
		pinned?: boolean;
		children: Snippet;
	};
	const {
		label,
		anchor,
		frame,
		side = "top",
		pinned = false,
		children,
	}: Props = $props();

	const customAnchor = $derived.by(() => {
		const rect = anchor;
		return frameMeasurable(() => rect, frame);
	});
</script>

<PopoverPrimitive.Root open>
	<PopoverContent
		{customAnchor}
		{side}
		align="center"
		sideOffset={8}
		collisionPadding={pinned ? pinnedPadding(side) : 8}
		trapFocus={false}
		interactOutsideBehavior="defer-otherwise-ignore"
		escapeKeydownBehavior="defer-otherwise-ignore"
		role="presentation"
		class="w-auto gap-0 rounded-none bg-transparent p-0 shadow-none ring-0"
		onOpenAutoFocus={(event) => event.preventDefault()}
		onCloseAutoFocus={(event) => event.preventDefault()}
	>
		<Toolbar.Root
			aria-label={label}
			class="flex items-center gap-0.5 whitespace-nowrap {menuSurface}"
		>
			{@render children()}
		</Toolbar.Root>
	</PopoverContent>
</PopoverPrimitive.Root>
