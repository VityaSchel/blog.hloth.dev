<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import * as DropdownMenu from "../../lib/components/ui/dropdown-menu/index.js";
	import GripVertical from "@lucide/svelte/icons/grip-vertical";
	import BlockMenu from "./BlockMenu.svelte";
	import DropLine from "../DropLine.svelte";
	import TableMenu from "../TableMenu.svelte";
	import GutterButton from "./GutterButton.svelte";
	import { anchorAt, remeasure, type HoverAnchor } from "../../chrome/anchors";
	import { gripRect } from "../../chrome/insert-anchor";
	import { gripCopy, gripOverMedia } from "../../chrome/gutter-grip";
	import { GRIP_SIZE } from "../../chrome/gutter-layout";
	import { endBlockDrag, startBlockDrag } from "../../plugins/block-drag";
	import { isInFootnotes } from "../../footnotes";
	import { handleSelection } from "../../chrome/block-selection-handle.svelte";
	import type { BlockSurface } from "../../chrome/surfaces";

	type GutterSurface = "insert" | "menu";

	type Props = {
		view: EditorView;
		version?: number;
		hover: HoverAnchor | null;
		layout?: number;
		pinned: HoverAnchor | null;
		block: BlockSurface | null;
		slug?: string;
		onmenu: (pos: number, keyboard: boolean) => void;
		oninsert: (pos: number, above: boolean) => void;
		onclose: () => void;
		onedit: (pos: number) => void;
		onsource: (pos: number) => void;
	};
	const {
		view,
		version = 0,
		hover,
		layout = 0,
		pinned,
		block,
		slug = "",
		onmenu,
		oninsert,
		onclose,
		onedit,
		onsource,
	}: Props = $props();
	const surface = $derived<GutterSurface | null>(block?.kind ?? null);
	let menu = $state<BlockSurface | null>(null);
	$effect.pre(() => {
		if (block?.kind === "menu") menu = block;
	});

	let grip = $state<HTMLElement | null>(null);
	let dragged = $state<HoverAnchor | null>(null);
	let pressed: HoverAnchor | null = null;
	let aiming = $state(false);

	const selection = handleSelection(view);
	const dragging = $derived(dragged !== null);
	const held = $derived((void layout, dragged && remeasure(view, dragged)));
	const head = $derived(
		(void layout,
		selection.head === null ? null : anchorAt(view, selection.head)),
	);
	const target = $derived(surface ? pinned : (held ?? hover ?? head));
	const footnote = $derived(
		target ? isInFootnotes(view.state.doc, target.pos) : false,
	);
	const box = $derived.by(() => {
		if (!target) return null;
		const { left } = gripRect(view, target);
		const top = Math.round(target.line - GRIP_SIZE / 2);
		return {
			left: Math.round(left),
			top,
			right: Math.round(left) + GRIP_SIZE,
			bottom: top + GRIP_SIZE,
		};
	});
	const overMedia = $derived(
		(void layout, target && box ? gripOverMedia(view, box) : false),
	);
	const aimedAt = $derived(target?.pos ?? null);
	$effect(() => {
		void aimedAt;
		aiming = grip?.matches(":hover") ?? false;
	});
	const preview = $derived(
		Boolean(target && (aiming || surface || dragging || target.edge)),
	);

	const menuOpen = {
		get: () => surface === "menu",
		set: (next: boolean) => {
			if (next && surface !== "menu" && target) onmenu(target.pos, false);
			else if (!next && surface === "menu") onclose();
		},
	};

	const toggleMenu = (event: MouseEvent) => {
		if (surface === "insert") view.focus();
		if (surface) return onclose();
		if (target) onmenu(target.pos, event.detail === 0);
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
{#if target && preview}
	<div
		class="postkit-block-target"
		aria-hidden="true"
		data-dragging={dragging ? "" : undefined}
		style:top="{target.rect.top}px"
		style:left="{target.rect.left}px"
		style:width="{target.rect.right - target.rect.left}px"
		style:height="{target.rect.bottom - target.rect.top}px"
	></div>
{/if}
{#if target && box}
	<div
		data-postkit-handle={target.pos}
		class="absolute flex size-6"
		class:opacity-0={dragging}
		style:top="{box.top}px"
		style:left="{box.left}px"
	>
		<DropdownMenu.Root bind:open={menuOpen.get, menuOpen.set}>
			<GutterButton
				bind:ref={grip}
				{...gripCopy(footnote)}
				{...selection.grip(target.pos)}
				{overMedia}
				open={surface !== null}
				aria-haspopup="menu"
				aria-keyshortcuts="Meta+/"
				data-popover-trigger
				class={footnote
					? "cursor-pointer"
					: "cursor-grab active:cursor-grabbing"}
				draggable={footnote ? "false" : "true"}
				onpointerenter={() => (aiming = true)}
				onpointerleave={() => (aiming = false)}
				onpointerdown={() => (pressed = target)}
				ondragstart={dragstart}
				ondragend={dragend}
				onclick={(event: MouseEvent) =>
					selection.extend(event, target?.pos) || toggleMenu(event)}
			>
				<GripVertical class="size-4" />
			</GutterButton>
			{#if block?.kind === "menu" && menu}
				<BlockMenu
					{view}
					{version}
					target={menu.target}
					origin={menu.origin}
					anchor={menu.anchor}
					{grip}
					{slug}
					{oninsert}
					{onedit}
					{onsource}
					{onclose}
				/>
			{/if}
		</DropdownMenu.Root>
	</div>
{/if}
