<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { Toolbar } from "bits-ui";
	import * as DropdownMenu from "../lib/components/ui/dropdown-menu/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import GripVertical from "@lucide/svelte/icons/grip-vertical";
	import Plus from "@lucide/svelte/icons/plus";
	import BlockMenu from "./BlockMenu.svelte";
	import DropLine from "./DropLine.svelte";
	import TableMenu from "./TableMenu.svelte";
	import { MediaQuery } from "svelte/reactivity";
	import { gutterLeft, remeasure, type HoverAnchor } from "../chrome/anchors";
	import { endBlockDrag, startBlockDrag } from "../plugins/block-drag";
	import { isInFootnotes } from "../footnotes";
	import { HANDLE_SIZE } from "../chrome/line-center";
	import { handleSelection } from "../chrome/block-selection-handle.svelte";

	type HandleSurface = "insert" | "menu";

	type Props = {
		view: EditorView;
		hover: HoverAnchor | null;
		layout?: number;
		pinned: HoverAnchor | null;
		surface: HandleSurface | null;
		onopen: (kind: HandleSurface, pos: number) => void;
		onclose: () => void;
		onedit: (pos: number) => void;
		onsource: (pos: number) => void;
	};
	const {
		view,
		hover,
		layout = 0,
		pinned,
		surface,
		onopen,
		onclose,
		onedit,
		onsource,
	}: Props = $props();

	const narrow = new MediaQuery("width < 808px");
	const BUTTON = $derived(narrow.current ? 16 : 24);
	const GAP = $derived(narrow.current ? 0 : 2);

	let grip = $state<HTMLElement | null>(null);
	let dragged = $state<HoverAnchor | null>(null);
	let pressed: HoverAnchor | null = null;
	let aiming = $state(false);

	const dragging = $derived(dragged !== null);
	const held = $derived((void layout, dragged && remeasure(view, dragged)));
	const target = $derived(surface ? pinned : (held ?? hover));
	const selection = handleSelection(view);
	const footnote = $derived(
		target ? isInFootnotes(view.state.doc, target.pos) : false,
	);
	const single = $derived(
		footnote || (narrow.current && target?.node.type.name === "table"),
	);
	const width = $derived(single ? BUTTON : BUTTON * 2 + GAP);
	const left = $derived(target ? gutterLeft(view, width, target) : 0);
	const top = $derived(target ? target.line - HANDLE_SIZE / 2 : 0);
	const outlined = $derived(
		Boolean(target && (aiming || surface || dragging || target.edge)),
	);

	const press = () => (pressed = target);

	const toggle = (which: HandleSurface) => {
		const block = target;
		if (surface === which) {
			onclose();
			if (which === "insert") view.focus();
			return;
		}
		if (!block) return;
		onopen(which, block.pos);
	};

	const menuOpen = {
		get: () => surface === "menu",
		set: (next: boolean) => {
			if (next && surface !== "menu" && target) onopen("menu", target.pos);
			else if (!next && surface === "menu") onclose();
		},
	};

	const dragstart = (event: DragEvent) => {
		const block = pressed ?? target;
		pressed = null;
		dragged = block && startBlockDrag(view, block.pos, event) ? block : null;
		if (!dragged) event.preventDefault();
	};

	const dragend = () => {
		dragged = null;
		endBlockDrag();
	};
</script>

<DropLine />
<TableMenu {view} />
{#if target && outlined}
	<div
		class="postkit-block-target"
		aria-hidden="true"
		style:top="{target.rect.top}px"
		style:left="{target.rect.left}px"
		style:width="{target.rect.right - target.rect.left}px"
		style:height="{target.rect.bottom - target.rect.top}px"
	></div>
{/if}
{#if target}
	<Toolbar.Root
		data-postkit-handle={target.pos}
		class="absolute flex h-6 items-center"
		aria-label="Block handle"
		onpointerenter={() => (aiming = true)}
		onpointerleave={() => (aiming = false)}
		style="top: {Math.round(top)}px; left: {Math.round(left)}px; gap: {GAP}px"
	>
		{#if !single}
			<Button
				variant="ghost"
				size="icon-xs"
				class="rounded-[6px] text-muted-foreground"
				style="width: {BUTTON}px"
				aria-label="Insert below"
				aria-expanded={surface === "insert"}
				data-popover-trigger
				onmousedown={(event: MouseEvent) => event.preventDefault()}
				onclick={() => toggle("insert")}
			>
				<Plus class="size-4" />
			</Button>
		{/if}
		<DropdownMenu.Root bind:open={menuOpen.get, menuOpen.set}>
			<Button
				bind:ref={grip}
				variant="ghost"
				size="icon-xs"
				class="relative rounded-[6px] text-muted-foreground {footnote
					? 'cursor-pointer'
					: 'cursor-grab active:cursor-grabbing'}"
				style="width: {BUTTON}px"
				{...selection.grip(target.pos)}
				data-postkit-hit={narrow.current && single ? "" : undefined}
				aria-haspopup="menu"
				aria-expanded={surface === "menu"}
				data-popover-trigger
				draggable={footnote ? "false" : "true"}
				onpointerdown={press}
				ondragstart={dragstart}
				ondragend={dragend}
				onclick={(event: MouseEvent) =>
					selection.extend(event, target?.pos) || toggle("menu")}
			>
				<GripVertical class="size-4" />
			</Button>
			<BlockMenu
				{view}
				pos={target.pos}
				anchor={grip}
				oninsert={single && !footnote ? () => toggle("insert") : undefined}
				{onedit}
				{onsource}
				{onclose}
			/>
		</DropdownMenu.Root>
	</Toolbar.Root>
{/if}
