<script lang="ts">
	import type { InsertGroup, Insertable } from "../../chrome/insertables";
	import InsertRows from "./InsertRows.svelte";
	import SlashRows from "./SlashRows.svelte";
	import PaletteEmpty from "./PaletteEmpty.svelte";

	type Props = {
		slash: boolean;
		query: string;
		groups: InsertGroup[] | null;
		rows: Insertable[];
		active: string | null;
		prefix: string;
		cap: number;
		list?: HTMLElement | null;
		onhover: (id: string) => void;
		onrun: (item: Insertable) => void;
	};
	let {
		slash,
		query,
		groups,
		rows,
		active,
		prefix,
		cap,
		list = $bindable(null),
		onhover,
		onrun,
	}: Props = $props();
</script>

<div
	bind:this={list}
	id="{prefix}-list"
	role="listbox"
	aria-label="Blocks"
	data-postkit-palette-list=""
	class="relative min-h-0 flex-1 overflow-y-auto overscroll-contain"
	style:max-height="{cap}px"
>
	{#if !rows.length}
		<PaletteEmpty {query} />
	{:else if slash}
		<SlashRows {groups} {rows} {active} {prefix} {onhover} {onrun} />
	{:else}
		<InsertRows groups={groups ?? []} {active} {prefix} {onhover} {onrun} />
	{/if}
</div>
