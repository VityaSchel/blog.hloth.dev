<script lang="ts">
	import Plus from "@lucide/svelte/icons/plus";
	import { Button } from "../lib/components/ui/button/index.js";
	import type { TableHover } from "../chrome/table-hover";
	import {
		EXTEND_STEP,
		columnStep,
		extendSteps,
		resizeTable,
		type ExtendAxis,
	} from "../chrome/table-extend";
	import {
		ghostCells,
		lastRowHeight,
		snappedRowOffset,
		trailingColumnFloor,
	} from "../chrome/table-ghosts";
	import type { TableEdit } from "../chrome/tables";
	import {
		COLUMN_BAR,
		COLUMN_GAP,
		GAP_ABOVE,
		boxStyle,
		columnBar,
		insideHit,
		rowExtendBar,
	} from "../chrome/table-bars";
	import type { EditorView } from "prosemirror-view";
	import {
		addedColumnSpans,
		reserveBelow,
		tableElement,
		type Span,
	} from "../chrome/table-preview";

	type Props = {
		view: EditorView;
		hover: TableHover;
		onedit: (edit: TableEdit) => void;
		onactive: (active: boolean) => void;
	};
	const { view, hover, onedit, onactive }: Props = $props();

	const SLOP = 4;
	const LABEL = { row: "Add row", column: "Add column" } as const;

	type Gesture = {
		axis: ExtendAxis;
		origin: number;
		delta: number;
		steps: number;
	};

	let gesture = $state<Gesture | null>(null);
	let dragged = false;
	let spans: Record<number, Span[] | null> = {};

	const coordinate = (axis: ExtendAxis, event: PointerEvent) =>
		axis === "row" ? event.clientY : event.clientX;

	const rowHeight = $derived(lastRowHeight(hover));
	const bar = $derived(columnBar(hover));
	const stepOf = (axis: ExtendAxis) =>
		axis === "row"
			? EXTEND_STEP.row
			: columnStep(hover.limit - bar.right - COLUMN_GAP - COLUMN_BAR);

	const addedRows = $derived(gesture?.axis === "row" ? gesture.steps : 0);
	const rowOffset = () => snappedRowOffset(hover, addedRows, rowHeight);
	const columnOffset = () =>
		gesture?.axis === "column"
			? Math.max(gesture.delta, trailingColumnFloor(hover))
			: 0;

	const columnSpans = (count: number) => () => {
		if (!(count in spans)) {
			const table = tableElement(view, hover.pos);
			spans[count] = table && addedColumnSpans(view, table, count);
		}
		return spans[count] ?? null;
	};

	$effect(() => {
		const table = addedRows > 0 ? tableElement(view, hover.pos) : null;
		if (table) return reserveBelow(table, addedRows * rowHeight);
	});

	const ghosts = $derived(
		gesture
			? ghostCells(
					hover,
					gesture.axis,
					gesture.steps,
					rowHeight,
					columnSpans(gesture.steps),
				)
			: [],
	);

	const rowBar = $derived(rowExtendBar(hover.below, gesture?.axis === "row"));
	const finish = (commit: boolean) => {
		const done = gesture;
		gesture = null;
		onactive(false);
		if (commit && done?.steps) onedit(resizeTable(done.axis, done.steps));
	};

	const cancel = (event: KeyboardEvent) => {
		if (event.key !== "Escape" || !gesture) return;
		event.preventDefault();
		event.stopPropagation();
		finish(false);
	};

	const down = (axis: ExtendAxis) => (event: PointerEvent) => {
		if (event.button !== 0) return;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		dragged = false;
		spans = {};
		gesture = { axis, origin: coordinate(axis, event), delta: 0, steps: 0 };
		onactive(true);
	};

	const move = (event: PointerEvent) => {
		if (!gesture) return;
		const delta = coordinate(gesture.axis, event) - gesture.origin;
		if (Math.abs(delta) >= SLOP) dragged = true;
		if (!dragged) return;
		gesture.delta = delta;
		gesture.steps = extendSteps(
			hover.node,
			gesture.axis,
			delta,
			stepOf(gesture.axis),
		);
	};

	const click = (axis: ExtendAxis) => () => {
		if (dragged) return void (dragged = false);
		onedit(resizeTable(axis, 1));
	};

	$effect(() => {
		if (!gesture) return;
		window.addEventListener("keydown", cancel, true);
		return () => window.removeEventListener("keydown", cancel, true);
	});
</script>

{#each ghosts as ghost, index (index)}
	<div
		class="postkit-table-ghost"
		aria-hidden="true"
		data-postkit-table-preview={gesture?.axis}
		data-remove={gesture && gesture.steps < 0 ? "" : undefined}
		style={boxStyle(
			ghost.left,
			ghost.top,
			ghost.right - ghost.left,
			ghost.bottom - ghost.top,
		)}
	></div>
{/each}
{#each ["row", "column"] as const as axis (axis)}
	<Button
		variant="ghost"
		size="icon-xs"
		class="postkit-table-extend"
		aria-label={LABEL[axis]}
		title="Click to add one, drag to add or remove several"
		data-axis={axis}
		data-extending={gesture?.axis === axis ? gesture.steps : undefined}
		data-inside={axis === "column" && bar.inside ? "" : undefined}
		style={axis === "row"
			? boxStyle(
					hover.rect.left,
					hover.rect.bottom + GAP_ABOVE + rowOffset(),
					bar.right - hover.rect.left,
					rowBar.height,
				) + rowBar.hit
			: boxStyle(
					Math.min(bar.left + columnOffset(), hover.limit - bar.width),
					hover.rect.top,
					bar.width,
					hover.rect.bottom - hover.rect.top,
				) + insideHit(bar, hover)}
		onmousedown={(event: MouseEvent) => event.preventDefault()}
		onpointerdown={down(axis)}
		onpointermove={move}
		onpointerup={() => finish(dragged)}
		onpointercancel={() => finish(false)}
		onclick={click(axis)}
	>
		<Plus />
	</Button>
{/each}
