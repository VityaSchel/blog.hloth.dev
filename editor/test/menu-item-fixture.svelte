<script lang="ts">
	import * as DropdownMenu from "../src/lib/components/ui/dropdown-menu/index.js";

	let { picked }: { picked: string[] } = $props();
</script>

<DropdownMenu.Root open>
	<DropdownMenu.Trigger>Rows</DropdownMenu.Trigger>
	<DropdownMenu.Content aria-label="Row actions">
		<DropdownMenu.Item onSelect={() => picked.push("insert")}>
			Insert below
		</DropdownMenu.Item>
		<DropdownMenu.Item
			disabled
			focusableWhenDisabled
			variant="destructive"
			onSelect={() => picked.push("delete")}
		>
			Delete row
		</DropdownMenu.Item>
		<DropdownMenu.Item disabled onSelect={() => picked.push("move")}>
			Move up
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
