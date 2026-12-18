<script lang="ts">
	import type { InsertGroup, Insertable } from "../../chrome/insertables";
	import PaletteOption from "./PaletteOption.svelte";

	type Props = {
		groups: InsertGroup[];
		active: string | null;
		prefix: string;
		onhover: (id: string) => void;
		onrun: (item: Insertable) => void;
	};
	const { groups, active, prefix, onhover, onrun }: Props = $props();
</script>

{#each groups as group (group.label)}
	<div role="group" aria-labelledby="{prefix}-{group.label}">
		<div
			id="{prefix}-{group.label}"
			data-palette-group-heading=""
			class="px-2 pt-2 pb-1 text-chrome-xs font-medium text-muted-foreground"
		>
			{group.label}
		</div>
		{#each group.items as item (item.id)}
			<PaletteOption
				{item}
				id="{prefix}-{item.id}"
				active={active === item.id}
				lines={2}
				{onhover}
				{onrun}
			/>
		{/each}
	</div>
{/each}
