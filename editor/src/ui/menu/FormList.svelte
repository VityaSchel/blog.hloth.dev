<script lang="ts">
	import * as DropdownMenu from "../../lib/components/ui/dropdown-menu/index.js";
	import Ungroup from "@lucide/svelte/icons/ungroup";
	import MenuRow from "../primitives/MenuRow.svelte";
	import HintTooltip from "../primitives/HintTooltip.svelte";
	import type {
		ImageForm,
		ImageFormEntry,
	} from "../../chrome/image-conversions";

	type Props = {
		entries: ImageFormEntry[];
		value: ImageForm | null;
		split?: number;
		onpick: (form: ImageForm) => void;
		onsplit?: () => void;
	};
	const { entries, value, split = 0, onpick, onsplit }: Props = $props();
</script>

<DropdownMenu.RadioGroup
	value={value ?? ""}
	onValueChange={(next) => onpick(next as ImageForm)}
>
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
			<DropdownMenu.RadioItem value={entry.key}>
				{#snippet children({ checked })}
					<MenuRow
						label={entry.label}
						icon={entry.icon}
						indicator={checked ? "check" : "reserve"}
					/>
				{/snippet}
			</DropdownMenu.RadioItem>
		{/if}
	{/each}
</DropdownMenu.RadioGroup>
{#if split > 1 && onsplit}
	<DropdownMenu.Separator />
	<DropdownMenu.Item onSelect={onsplit}>
		<MenuRow
			label="Split into {split} images"
			icon={Ungroup}
			indicator="reserve"
		/>
	</DropdownMenu.Item>
{/if}
