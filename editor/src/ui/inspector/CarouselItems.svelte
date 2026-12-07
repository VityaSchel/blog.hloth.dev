<script lang="ts">
	import { onMount, tick, untrack } from "svelte";
	import ImagePlusIcon from "@lucide/svelte/icons/image-plus";
	import { Button } from "../../lib/components/ui/button/index.js";
	import { cn } from "../../lib/utils";
	import CarouselItemRow, { type ListRow } from "./CarouselItemRow.svelte";
	import CarouselUploadRow from "../content/CarouselUploadRow.svelte";
	import {
		cellOfTarget,
		gapTop,
		gridAction,
		type Cell,
	} from "../content/carousel-grid";
	import { focusAfterShell, takeFocus } from "../content/carousel-focus";
	import {
		ListDrag,
		type ListDragStart,
	} from "../content/carousel-list-drag.svelte";
	import {
		rowsAt,
		type UploadAction,
		type UploadRow,
	} from "../content/carousel-uploads";

	type Props = {
		rows: ListRow[];
		label?: string;
		count: string;
		missing: boolean;
		onopen: (index: number) => void;
		onmove: (index: number, delta: number) => void;
		onremove: (index: number) => void;
		onadd: () => void;
		onsplit?: (() => void) | null;
		onnextmissing: () => void;
		onfiles: (files: File[], gap: number) => void;
		onreorder: (from: number, to: number) => void;
		uploads?: UploadRow[];
		onupload?: (row: UploadRow, action: UploadAction) => void;
		drag?: ListDragStart | null;
		class?: string;
	};
	const {
		rows,
		label = "Carousel items",
		count,
		missing,
		onopen,
		onmove,
		onremove,
		onadd,
		onsplit = null,
		onnextmissing,
		onfiles,
		onreorder,
		uploads = [],
		onupload = () => undefined,
		drag: start = null,
		class: className,
	}: Props = $props();

	let active = $state(0);
	let cell = $state<Cell>(0);
	let menu = $state<number | null>(null);
	let grid = $state<HTMLElement | null>(null);
	const drag = new ListDrag(
		() => grid,
		() => ({ onfiles, onreorder }),
		untrack(() => start),
	);

	$effect(() => {
		if (active > rows.length - 1) active = Math.max(0, rows.length - 1);
	});

	const cellOf = (row: number, at: Cell) =>
		grid?.querySelector<HTMLElement>(
			`[data-carousel-row="${row}"] ${at ? "[data-carousel-menu]" : "[data-carousel-item]"}`,
		);
	const focusCell = async (row: number, at: Cell) => {
		active = row;
		cell = at;
		await tick();
		cellOf(row, at)?.focus();
	};

	onMount(() => {
		const asked = takeFocus("row");
		if (!asked) return;
		const index = (active = Math.min(asked.index, rows.length - 1));
		focusAfterShell(() => cellOf(index, 0));
	});

	const onfocusin = (event: FocusEvent) => {
		const found = cellOfTarget(event.target);
		if (found) [active, cell] = found;
	};
	const onkeydown = (event: KeyboardEvent) => {
		if (event.isComposing || event.defaultPrevented) return;
		const action = gridAction(event, active, cell, rows.length);
		if (!action) return;
		event.preventDefault();
		if (action.kind === "focus") return void focusCell(action.row, action.cell);
		if (action.kind === "menu") return void (menu = active);
		if (action.kind === "remove") {
			const next = Math.min(active, rows.length - 2);
			onremove(active);
			if (next >= 0) void focusCell(next, 0);
			return;
		}
		const target = active + action.delta;
		if (target < 0 || target >= rows.length) return;
		onmove(active, action.delta);
		void focusCell(target, cell);
	};

	const lineTop = $derived(
		drag.gap === null || !grid ? 0 : gapTop(grid, drag.gap),
	);
</script>

{#snippet pending(index: number)}
	{#each rowsAt(uploads, index, index === rows.length) as upload (upload.id)}
		<CarouselUploadRow
			{upload}
			onaction={(action) => onupload(upload, action)}
		/>
	{/each}
{/snippet}

<section
	class={cn("postkit-field @container flex flex-col gap-2", className)}
	aria-label="Items"
>
	<div class="flex min-h-6 items-center justify-between gap-2">
		<span class="text-chrome-sm text-muted-foreground" data-carousel-count>
			{count}
		</span>
		{#if missing}
			<Button variant="ghost" size="xs" onclick={onnextmissing}>
				Next missing alt
			</Button>
		{/if}
	</div>
	<div
		bind:this={grid}
		role="grid"
		tabindex="-1"
		aria-label={label}
		aria-rowcount={rows.length + uploads.length}
		data-carousel-grid
		class="relative -mx-1 flex flex-col"
		{onkeydown}
		{onfocusin}
		ondragover={drag.over}
		ondragenter={drag.over}
		ondragleave={drag.leave}
		ondrop={drag.drop}
		ondragend={drag.reset}
	>
		{#each rows as row, index (index)}
			{@render pending(index)}
			<CarouselItemRow
				{row}
				count={rows.length}
				active={active === index}
				{cell}
				menuOpen={menu === index}
				dragging={drag.from === index}
				onopen={() => onopen(index)}
				onmove={(delta) => onmove(index, delta)}
				onremove={() => onremove(index)}
				onmenu={(open) => (menu = open ? index : null)}
				ongrip={drag.start(index)}
			/>
		{/each}
		{@render pending(rows.length)}
		{#if drag.gap !== null}
			<div
				data-carousel-drop-line
				class="pointer-events-none absolute inset-x-1 h-0.5 rounded-full bg-ring"
				style="top: {lineTop}px"
			></div>
		{/if}
	</div>
	<div class="flex flex-wrap items-center gap-2">
		<Button variant="outline" class="@max-sm:w-full" onclick={onadd}>
			<ImagePlusIcon />Add images or videos…
		</Button>
		{#if onsplit}
			<Button variant="ghost" size="xs" onclick={onsplit}>
				Split into {rows.length} images
			</Button>
		{/if}
		<span class="text-chrome-xs text-muted-foreground">or drop files here</span>
	</div>
</section>
