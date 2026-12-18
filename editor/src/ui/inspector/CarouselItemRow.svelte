<script lang="ts">
	import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
	import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
	import ImageIcon from "@lucide/svelte/icons/image";
	import PlayIcon from "@lucide/svelte/icons/play";
	import * as DropdownMenu from "../../lib/components/ui/dropdown-menu/index.js";
	import MiddleText from "../primitives/MiddleText.svelte";
	import MenuRow from "../primitives/MenuRow.svelte";
	import { cn } from "../../lib/utils";
	import { rowLabel, type ItemRow } from "../content/carousel-list";

	export type ListRow = ItemRow & {
		thumbnail: string | null;
		duration: string | null;
	};

	type Props = {
		row: ListRow;
		count: number;
		active: boolean;
		cell: 0 | 1;
		menuOpen: boolean;
		dragging: boolean;
		onopen: () => void;
		onmove: (delta: number) => void;
		onremove: () => void;
		onmenu: (open: boolean) => void;
		ongrip: (event: DragEvent) => void;
	};
	const {
		row,
		count,
		active,
		cell,
		menuOpen,
		dragging,
		onopen,
		onmove,
		onremove,
		onmenu,
		ongrip,
	}: Props = $props();
</script>

<div
	role="row"
	data-carousel-row={row.index}
	data-dragging={dragging || undefined}
	class={cn(
		"group/row relative flex h-11 items-center gap-1 rounded-md pr-1 hover:bg-postkit-hover",
		dragging && "bg-postkit-block-selected",
	)}
>
	<span
		aria-hidden="true"
		draggable="true"
		data-carousel-grip
		class="flex h-11 w-5 shrink-0 cursor-grab items-center justify-center text-muted-foreground"
		ondragstart={ongrip}
	>
		<GripVerticalIcon class="size-4" />
	</span>
	<div role="gridcell" class="flex min-w-0 flex-1">
		<button
			type="button"
			data-carousel-item
			tabindex={active && cell === 0 ? 0 : -1}
			aria-label={rowLabel(row, count)}
			class="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-1 text-left focus-ring"
			onclick={onopen}
		>
			<span
				class="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted bg-cover bg-center text-muted-foreground"
				style={row.thumbnail ? `background-image: url("${row.thumbnail}")` : ""}
				aria-hidden="true"
			>
				{#if !row.thumbnail}<ImageIcon class="size-4" />{/if}
				{#if row.kind === "video"}
					<PlayIcon
						class="absolute right-0.5 bottom-0.5 size-3 fill-current text-background"
					/>
				{/if}
			</span>
			<span class="flex min-w-0 flex-1 flex-col" aria-hidden="true">
				<MiddleText
					text={row.name}
					class="text-chrome-sm leading-5 text-postkit-ink"
				/>
				<span
					class={cn(
						"truncate text-chrome-xs leading-4 group-hover/row:text-postkit-ink",
						dragging
							? "text-postkit-ink"
							: row.alt.trim()
								? "text-muted-foreground"
								: "text-postkit-warning",
					)}
				>
					{row.alt.trim() || "No alt text"}{row.duration
						? ` · ${row.duration}`
						: ""}
				</span>
			</span>
		</button>
	</div>
	<div role="gridcell" class="flex shrink-0">
		<DropdownMenu.Root open={menuOpen} onOpenChange={onmenu}>
			<DropdownMenu.Trigger
				data-carousel-menu
				tabindex={active && cell === 1 ? 0 : -1}
				aria-label="{row.name} actions"
				aria-keyshortcuts="Meta+Slash"
				class="flex size-8 items-center justify-center rounded-md text-muted-foreground focus-ring hover:bg-postkit-hover hover:text-postkit-ink"
			>
				<EllipsisIcon class="size-4" />
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-44">
				<DropdownMenu.Item
					disabled={row.index === 0}
					onSelect={() => onmove(-1)}
				>
					<MenuRow
						label="Move up"
						command="carousel.rowUp"
						scope="carousel-list"
					/>
				</DropdownMenu.Item>
				<DropdownMenu.Item
					disabled={row.index === count - 1}
					onSelect={() => onmove(1)}
				>
					<MenuRow
						label="Move down"
						command="carousel.rowDown"
						scope="carousel-list"
					/>
				</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={onopen}>
					<MenuRow label="Edit settings" />
				</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.Item variant="destructive" onSelect={onremove}>
					<MenuRow
						label="Remove"
						command="carousel.rowRemove"
						scope="carousel-list"
						destructive
					/>
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</div>
</div>
