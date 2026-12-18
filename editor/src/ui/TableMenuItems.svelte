<script lang="ts">
	import { refocusEditor } from "../chrome/menu-placement";
	import type { Node as PmNode } from "prosemirror-model";
	import type { EditorView } from "prosemirror-view";
	import type { Component } from "svelte";
	import * as DropdownMenu from "../lib/components/ui/dropdown-menu/index.js";
	import ArrowUp from "@lucide/svelte/icons/arrow-up";
	import ArrowDown from "@lucide/svelte/icons/arrow-down";
	import ArrowLeft from "@lucide/svelte/icons/arrow-left";
	import ArrowRight from "@lucide/svelte/icons/arrow-right";
	import RowAbove from "@lucide/svelte/icons/between-horizontal-start";
	import RowBelow from "@lucide/svelte/icons/between-horizontal-end";
	import ColumnLeft from "@lucide/svelte/icons/between-vertical-start";
	import ColumnRight from "@lucide/svelte/icons/between-vertical-end";
	import AlignStart from "@lucide/svelte/icons/text-align-start";
	import AlignCenter from "@lucide/svelte/icons/text-align-center";
	import AlignEnd from "@lucide/svelte/icons/text-align-end";
	import Ban from "@lucide/svelte/icons/ban";
	import Trash2 from "@lucide/svelte/icons/trash-2";
	import {
		alignColumn,
		canEdit,
		deleteColumn,
		deleteRow,
		insertColumn,
		insertRow,
		moveColumn,
		moveRow,
		type Align,
		type TableEdit,
	} from "../chrome/tables";

	type Props = {
		view: EditorView;
		kind: "row" | "column";
		index: number;
		node: PmNode;
		anchor: HTMLElement | null;
		onedit: (edit: TableEdit) => void;
	};
	const { view, kind, index, node, anchor, onedit }: Props = $props();

	type Entry = {
		label: string;
		icon: Component;
		edit: TableEdit;
	};

	let content = $state<HTMLElement | null>(null);

	const rowEntries = (): Entry[] => [
		{ label: "Insert above", icon: RowAbove, edit: insertRow(index) },
		{ label: "Insert below", icon: RowBelow, edit: insertRow(index + 1) },
		{ label: "Move up", icon: ArrowUp, edit: moveRow(index, index - 1) },
		{ label: "Move down", icon: ArrowDown, edit: moveRow(index, index + 1) },
	];

	const columnEntries = (): Entry[] => [
		{ label: "Insert left", icon: ColumnLeft, edit: insertColumn(index) },
		{ label: "Insert right", icon: ColumnRight, edit: insertColumn(index + 1) },
		{ label: "Move left", icon: ArrowLeft, edit: moveColumn(index, index - 1) },
		{
			label: "Move right",
			icon: ArrowRight,
			edit: moveColumn(index, index + 1),
		},
	];

	const alignments: { label: string; icon: Component; value: Align }[] = [
		{ label: "Align left", icon: AlignStart, value: "left" },
		{ label: "Align center", icon: AlignCenter, value: "center" },
		{ label: "Align right", icon: AlignEnd, value: "right" },
		{ label: "No alignment", icon: Ban, value: null },
	];

	const entries = $derived(kind === "row" ? rowEntries() : columnEntries());
	const removal = $derived(
		kind === "row"
			? { label: "Delete row", edit: deleteRow(index) }
			: { label: "Delete column", edit: deleteColumn(index) },
	);
</script>

<DropdownMenu.Content
	bind:ref={content}
	aria-label={kind === "row" ? "Row actions" : "Column actions"}
	customAnchor={anchor}
	preventScroll={false}
	side={kind === "row" ? "right" : "bottom"}
	align="start"
	sideOffset={6}
	class="w-auto min-w-48"
	onOpenAutoFocus={(event) => {
		event.preventDefault();
		content
			?.querySelector<HTMLElement>('[role="menuitem"]:not([data-disabled])')
			?.focus({ preventScroll: true });
	}}
	onCloseAutoFocus={refocusEditor(view)}
>
	{#each entries as entry (entry.label)}
		<DropdownMenu.Item
			disabled={!canEdit(node, entry.edit)}
			onSelect={() => onedit(entry.edit)}
		>
			<entry.icon size={16} />
			<span class="flex-1 text-left">{entry.label}</span>
		</DropdownMenu.Item>
	{/each}
	{#if kind === "column"}
		<DropdownMenu.Separator />
		<DropdownMenu.RadioGroup
			value={(node.attrs.align as Align[])[index] ?? "none"}
			onValueChange={(value) =>
				onedit(alignColumn(index, value === "none" ? null : (value as Align)))}
		>
			{#each alignments as entry (entry.label)}
				<DropdownMenu.RadioItem value={entry.value ?? "none"} class="px-2">
					<entry.icon size={16} />
					<span class="flex-1 text-left">{entry.label}</span>
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	{/if}
	<DropdownMenu.Separator />
	<DropdownMenu.Item
		variant="destructive"
		disabled={!canEdit(node, removal.edit)}
		onSelect={() => onedit(removal.edit)}
	>
		<Trash2 size={16} />
		<span class="flex-1 text-left">{removal.label}</span>
	</DropdownMenu.Item>
</DropdownMenu.Content>
