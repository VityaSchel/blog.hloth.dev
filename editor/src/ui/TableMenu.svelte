<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import GripVertical from "@lucide/svelte/icons/grip-vertical";
	import GripHorizontal from "@lucide/svelte/icons/grip-horizontal";
	import * as DropdownMenu from "../lib/components/ui/dropdown-menu/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import TableMenuItems from "./TableMenuItems.svelte";
	import TableExtend from "./TableExtend.svelte";
	import { tableAt, type TableHover } from "../chrome/table-hover";
	import { editTable, type TableEdit } from "../chrome/tables";
	import { restingPointer, type Point } from "../chrome/pointer-track";
	import type { Rect } from "../chrome/geometry";
	import { revealCaretCell } from "../chrome/table-reveal";
	import { isTableScroller } from "../chrome/table-scroll";
	import { tableElement } from "../chrome/table-preview";
	import { boxStyle } from "../chrome/table-bars";

	type Props = { view: EditorView };
	const { view }: Props = $props();

	const GRIP = 14;
	const LONG = 22;
	const INSIDE_BAR = ".postkit-table-extend[data-inside]";

	let pointer = $state<Point | null>(restingPointer());
	let open = $state<"row" | "column" | null>(null);
	let pinned = $state<TableHover | null>(null);
	let rowGrip = $state<HTMLElement | null>(null);
	let columnGrip = $state<HTMLElement | null>(null);
	let tick = $state(0);
	let extending = $state(false);
	let layout = $state(0);

	$effect(() => {
		const observer = new ResizeObserver(() => (layout += 1));
		const scrolled = (event: Event) => {
			if (isTableScroller(event.target)) layout += 1;
		};
		observer.observe(view.dom);
		view.dom.addEventListener("scroll", scrolled, true);
		return () => {
			observer.disconnect();
			view.dom.removeEventListener("scroll", scrolled, true);
		};
	});

	const refreshed = (target: TableHover | null) => {
		const cell =
			target &&
			tableElement(view, target.pos)?.rows[target.row]?.cells[target.column];
		if (!target || !cell) return target;
		const box = cell.getBoundingClientRect();
		const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
		return tableAt(view, center) ?? target;
	};

	$effect(() => {
		const track = (event: PointerEvent) => {
			const over = event.target instanceof Element ? event.target : null;
			const chrome = over?.closest(".postkit-chrome, [role='menu']");
			if (open || (chrome && !over?.closest(INSIDE_BAR))) return;
			pointer = { x: event.clientX, y: event.clientY };
		};
		document.addEventListener("pointermove", track, true);
		return () => document.removeEventListener("pointermove", track, true);
	});

	const live = $derived(
		(void tick, void layout, pointer ? tableAt(view, pointer) : null),
	);
	const hover = $derived(
		(void layout, open || extending ? refreshed(pinned) : live),
	);

	const menu = (which: "row" | "column") => ({
		get: () => open === which,
		set: (next: boolean) => {
			if (next) pinned = live ?? pinned;
			open = next ? which : null;
		},
	});
	const rowMenu = menu("row");
	const columnMenu = menu("column");

	const extend = (active: boolean) => {
		if (active) pinned = live ?? pinned;
		extending = active;
	};

	const columnLeft = (target: TableHover, column: Rect) => {
		const from = Math.max(column.left, target.clip.left);
		const to = Math.min(column.right, target.clip.right);
		const centered = (from + to - LONG) / 2;
		return Math.max(
			target.clip.left,
			Math.min(centered, target.clip.right - LONG),
		);
	};

	const apply = (edit: TableEdit) => {
		const target = hover;
		open = null;
		if (!target) return;
		const tr = editTable(view.state, target.pos, edit);
		if (tr) view.dispatch(tr.scrollIntoView());
		view.focus();
		requestAnimationFrame(() => {
			revealCaretCell(view);
			tick += 1;
		});
	};
</script>

{#if hover}
	{@const row = hover.rows[hover.row]}
	{@const column = hover.columns[hover.column]}
	{#if row}
		<DropdownMenu.Root bind:open={rowMenu.get, rowMenu.set}>
			<Button
				bind:ref={rowGrip}
				variant="outline"
				size="icon-xs"
				class="postkit-table-grip"
				data-axis="row"
				aria-label="Row actions"
				aria-haspopup="menu"
				aria-expanded={open === "row"}
				data-popover-trigger
				style={boxStyle(
					hover.rect.left - GRIP / 2,
					row.top + (row.bottom - row.top - LONG) / 2,
					GRIP,
					LONG,
				)}
				onmousedown={(event: MouseEvent) => event.preventDefault()}
				onclick={() => rowMenu.set(open !== "row")}
			>
				<GripVertical />
			</Button>
			<TableMenuItems
				kind="row"
				index={hover.row}
				node={hover.node}
				anchor={rowGrip}
				{view}
				onedit={apply}
			/>
		</DropdownMenu.Root>
	{/if}
	{#if column}
		<DropdownMenu.Root bind:open={columnMenu.get, columnMenu.set}>
			<Button
				bind:ref={columnGrip}
				variant="outline"
				size="icon-xs"
				class="postkit-table-grip"
				data-axis="column"
				aria-label="Column actions"
				aria-haspopup="menu"
				aria-expanded={open === "column"}
				data-popover-trigger
				style={boxStyle(
					columnLeft(hover, column),
					hover.rect.top - GRIP / 2,
					LONG,
					GRIP,
				)}
				onmousedown={(event: MouseEvent) => event.preventDefault()}
				onclick={() => columnMenu.set(open !== "column")}
			>
				<GripHorizontal />
			</Button>
			<TableMenuItems
				kind="column"
				index={hover.column}
				node={hover.node}
				anchor={columnGrip}
				{view}
				onedit={apply}
			/>
		</DropdownMenu.Root>
	{/if}
	<TableExtend {view} {hover} onedit={apply} onactive={extend} />
{/if}
