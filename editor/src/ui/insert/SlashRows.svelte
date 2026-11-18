<script lang="ts">
	import type { InsertGroup, Insertable } from "../../chrome/insertables";
	import PaletteOption from "./PaletteOption.svelte";

	type Props = {
		groups: InsertGroup[] | null;
		rows: Insertable[];
		active: string | null;
		prefix: string;
		onhover: (id: string) => void;
		onrun: (item: Insertable) => void;
	};
	const { groups, rows, active, prefix, onhover, onrun }: Props = $props();
</script>

{#snippet option(item: Insertable)}
	<PaletteOption
		{item}
		id="{prefix}-{item.id}"
		active={active === item.id}
		lines={1}
		{onhover}
		{onrun}
	/>
{/snippet}

{#if groups}
	{#each groups as group (group.label)}
		<div role="group" aria-labelledby="{prefix}-{group.label}">
			<div
				id="{prefix}-{group.label}"
				data-palette-group-heading=""
				class="px-2 pt-2 pb-1 text-chrome-xs font-medium text-muted-foreground"
			>
				{group.label}
			</div>
			{#each group.items as item (item.id)}{@render option(item)}{/each}
		</div>
	{/each}
{:else}
	{#each rows as item (item.id)}{@render option(item)}{/each}
{/if}
