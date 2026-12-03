<script lang="ts">
	import * as DropdownMenu from "../../lib/components/ui/dropdown-menu/index.js";
	import MenuRow from "../primitives/MenuRow.svelte";
	import HintTooltip from "../primitives/HintTooltip.svelte";
	import { ariaKeyshortcuts } from "../primitives/shortcut";
	import type { TurnIntoEntry } from "../../chrome/turn-into";

	type Entry = TurnIntoEntry & { reason?: string | null };
	type Props = {
		entries: Entry[];
		value: string | null;
		onpick: (key: string) => void;
	};
	const { entries, value, onpick }: Props = $props();
</script>

<DropdownMenu.RadioGroup value={value ?? ""} onValueChange={onpick}>
	{#each entries as entry (entry.key)}
		{#if entry.reason}
			<HintTooltip
				label={entry.label}
				reason={entry.reason}
				side="right"
				immediate
			>
				{#snippet child({ props })}
					<DropdownMenu.RadioItem
						{...props}
						value={entry.key}
						disabled
						class="data-[disabled]:pointer-events-auto"
					>
						<MenuRow
							label={entry.label}
							icon={entry.icon}
							indicator="reserve"
						/>
					</DropdownMenu.RadioItem>
				{/snippet}
			</HintTooltip>
		{:else}
			<DropdownMenu.RadioItem
				value={entry.key}
				aria-keyshortcuts={ariaKeyshortcuts(entry.command)}
			>
				{#snippet children({ checked })}
					<MenuRow
						label={entry.label}
						icon={entry.icon}
						command={entry.command}
						indicator={checked ? "check" : "reserve"}
					/>
				{/snippet}
			</DropdownMenu.RadioItem>
		{/if}
	{/each}
</DropdownMenu.RadioGroup>
