<script lang="ts">
	import HeadingIcon from "@lucide/svelte/icons/heading-2";
	import TrashIcon from "@lucide/svelte/icons/trash-2";
	import * as Command from "../src/lib/components/ui/command/index.js";
	import * as DropdownMenu from "../src/lib/components/ui/dropdown-menu/index.js";
	import * as Tooltip from "../src/lib/components/ui/tooltip/index.js";
	import CommandFooter from "../src/ui/primitives/CommandFooter.svelte";
	import CommandRow from "../src/ui/primitives/CommandRow.svelte";
	import MenuRow from "../src/ui/primitives/MenuRow.svelte";
	import MiddleText from "../src/ui/primitives/MiddleText.svelte";

	let { verb, emoji }: { verb?: string; emoji?: string } = $props();
	let style = $state("heading2");
</script>

<DropdownMenu.Root open>
	<DropdownMenu.Trigger>Block</DropdownMenu.Trigger>
	<DropdownMenu.Content
		aria-label="Block actions"
		onOpenAutoFocus={(event) => event.preventDefault()}
	>
		<DropdownMenu.Sub open>
			<DropdownMenu.SubTrigger id="turn-into">
				<MenuRow label="Turn into" value="Heading 2" submenu />
			</DropdownMenu.SubTrigger>
			<DropdownMenu.SubContent>
				<DropdownMenu.RadioGroup bind:value={style}>
					<DropdownMenu.RadioItem value="heading2" id="radio-heading">
						{#snippet children({ checked })}
							<MenuRow
								label="Heading 2"
								icon={HeadingIcon}
								indicator={checked ? "check" : "reserve"}
								trigger="## "
								command="style.heading2"
							/>
						{/snippet}
					</DropdownMenu.RadioItem>
					<DropdownMenu.RadioItem value="default" id="radio-default">
						<MenuRow
							label="Default"
							description="No colon in the separator row"
						/>
					</DropdownMenu.RadioItem>
				</DropdownMenu.RadioGroup>
			</DropdownMenu.SubContent>
		</DropdownMenu.Sub>
		<DropdownMenu.Item id="clear">
			<MenuRow label="Clear formatting" description="Removes marks and links" />
		</DropdownMenu.Item>
		<DropdownMenu.Item id="delete" variant="destructive">
			<MenuRow label="Delete" icon={TrashIcon} destructive />
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<Command.Root label="Insert">
	<Command.List>
		<Command.Item value="heading" id="cmd-heading">
			<CommandRow
				label="Heading 2"
				description="Section title"
				trigger="## "
				icon={HeadingIcon}
			/>
		</Command.Item>
		<Command.Item value="bold" id="cmd-bold">
			<CommandRow label="Bold" command="mark.bold" trigger="**" />
		</Command.Item>
	</Command.List>
	<div id="footer-plain"><CommandFooter {verb} /></div>
	<div id="footer-left">
		<CommandFooter verb="Insert">
			{#snippet left()}{emoji}{/snippet}
		</CommandFooter>
	</div>
</Command.Root>

<Tooltip.Provider>
	<div id="middle">
		<MiddleText text="IMG_20261018_123456789_final-v2.avif" max={20} />
	</div>
	<div id="middle-short"><MiddleText text="cover.avif" max={20} /></div>
</Tooltip.Provider>
