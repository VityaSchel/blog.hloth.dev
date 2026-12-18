<script lang="ts">
	import { Toolbar } from "bits-ui";
	import BoldIcon from "@lucide/svelte/icons/bold";
	import * as Tooltip from "../src/lib/components/ui/tooltip/index.js";
	import HintTooltip from "../src/ui/primitives/HintTooltip.svelte";
	import ToolButton from "../src/ui/primitives/ToolButton.svelte";

	let {
		clicks,
		open = $bindable(false),
		pressed = $bindable(false),
	}: { clicks: string[]; open?: boolean; pressed?: boolean } = $props();
</script>

<Tooltip.Provider>
	<HintTooltip
		id="grip"
		label="Drag to move"
		hint="Click to select"
		command="mark.bold"
		delay={0}
		bind:open
	>
		{#snippet child({ props })}
			<span role="button" tabindex="0" {...props}>grip</span>
		{/snippet}
	</HintTooltip>
	<ToolButton
		id="bold"
		command="test.bold"
		onclick={() => clicks.push("bold")}
	/>
	<ToolButton
		id="italic"
		command="test.italic"
		{pressed}
		onPressedChange={(next) => {
			pressed = next;
			clicks.push(`italic ${next}`);
		}}
	/>
	<ToolButton
		id="code"
		label="Inline code"
		icon={BoldIcon}
		size="icon-xs"
		disabledReason="Not available in a code block"
		onclick={() => clicks.push("code")}
	/>
	<Toolbar.Root aria-label="Formatting">
		<ToolButton
			id="strike"
			command="test.strike"
			toolbarItem
			{pressed}
			onPressedChange={(next) => clicks.push(`strike ${next}`)}
		/>
	</Toolbar.Root>
</Tooltip.Provider>
