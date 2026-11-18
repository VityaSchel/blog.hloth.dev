<script lang="ts">
	import type { TurnIntoEntry } from "../chrome/turn-into";
	import * as DropdownMenu from "../lib/components/ui/dropdown-menu/index.js";
	import Pilcrow from "@lucide/svelte/icons/pilcrow";

	type Props = {
		entries: TurnIntoEntry[];
		value: string;
		onpick: (key: string) => void;
	};
	const { entries, value, onpick }: Props = $props();
</script>

<DropdownMenu.Sub>
	<DropdownMenu.SubTrigger>
		<Pilcrow size={16} />
		<span class="flex-1 text-left">Turn into</span>
	</DropdownMenu.SubTrigger>
	<DropdownMenu.SubContent aria-label="Turn into" class="w-auto min-w-52">
		<DropdownMenu.RadioGroup {value} onValueChange={onpick}>
			{#each entries as entry (entry.key)}
				<DropdownMenu.RadioItem value={entry.key} class="px-2">
					<entry.icon size={16} />
					<span class="flex-1 text-left">{entry.label}</span>
					<span class="size-4 shrink-0" aria-hidden="true"></span>
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.SubContent>
</DropdownMenu.Sub>
