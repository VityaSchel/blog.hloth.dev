<script lang="ts">
	import type { Component } from "svelte";
	import * as DropdownMenu from "../../lib/components/ui/dropdown-menu/index.js";
	import ArrowDown from "@lucide/svelte/icons/arrow-down";
	import ArrowUp from "@lucide/svelte/icons/arrow-up";
	import BetweenVerticalEnd from "@lucide/svelte/icons/between-vertical-end";
	import BetweenVerticalStart from "@lucide/svelte/icons/between-vertical-start";
	import Captions from "@lucide/svelte/icons/captions";
	import Code from "@lucide/svelte/icons/code";
	import Copy from "@lucide/svelte/icons/copy";
	import CornerLeftUp from "@lucide/svelte/icons/corner-left-up";
	import ImagePlus from "@lucide/svelte/icons/image-plus";
	import PanelTop from "@lucide/svelte/icons/panel-top";
	import Pilcrow from "@lucide/svelte/icons/pilcrow";
	import Replace from "@lucide/svelte/icons/replace";
	import SlidersHorizontal from "@lucide/svelte/icons/sliders-horizontal";
	import Trash2 from "@lucide/svelte/icons/trash-2";
	import MenuRow from "../primitives/MenuRow.svelte";
	import HintTooltip from "../primitives/HintTooltip.svelte";
	import { ariaKeyshortcuts } from "../primitives/shortcut";
	import type {
		ActionId,
		BlockAction,
		BlockMenuModel,
	} from "../../chrome/block-actions";
	import BlockSubmenu from "./BlockSubmenu.svelte";
	import type { SubmenuProps } from "./block-submenu";

	type Props = {
		model: BlockMenuModel;
		explained: ActionId | null;
		submenu: SubmenuProps;
		onrun: (action: BlockAction) => void;
	};
	const { model, explained, submenu, onrun }: Props = $props();

	const ICONS: Record<ActionId, Component> = {
		"block.insertBelow": BetweenVerticalEnd,
		"block.insertAbove": BetweenVerticalStart,
		"block.turnInto": Pilcrow,
		"block.form": Replace,
		"block.settings": SlidersHorizontal,
		"block.source": Code,
		"block.addMedia": ImagePlus,
		"block.addCaption": Captions,
		"block.headerRow": PanelTop,
		"block.duplicate": Copy,
		"block.moveUp": ArrowUp,
		"block.moveDown": ArrowDown,
		"block.delete": Trash2,
		"block.goToReference": CornerLeftUp,
	};

	const command = (action: BlockAction) =>
		action.keyed ? action.id : undefined;
</script>

{#snippet row(action: BlockAction)}
	<MenuRow
		label={action.label}
		icon={ICONS[action.id]}
		command={command(action)}
		scope="blocks"
		destructive={action.destructive}
	/>
{/snippet}

{#if model.label}
	<DropdownMenu.Label class="flex h-7 items-center px-2">
		{model.label}
	</DropdownMenu.Label>
{/if}
{#each model.groups as group, index (index)}
	{#if index > 0 && group.length}<DropdownMenu.Separator />{/if}
	{#each group as action (action.id)}
		{#if action.submenu}
			<BlockSubmenu {action} icon={ICONS[action.id]} {...submenu} />
		{:else if action.checked !== undefined}
			<DropdownMenu.CheckboxItem
				data-action={action.id}
				checked={action.checked}
				class="pr-2 [&>[data-slot=dropdown-menu-checkbox-item-indicator]]:hidden"
				onCheckedChange={() => onrun(action)}
			>
				{@render row(action)}
				<span
					aria-hidden="true"
					data-slot="menu-switch"
					data-state={action.checked ? "checked" : "unchecked"}
					class="group/switch ms-2 inline-flex h-3.5 w-6 shrink-0 items-center rounded-full border border-transparent transition-colors data-[state=checked]:bg-primary data-[state=unchecked]:bg-foreground/20"
				>
					<span
						class="block size-3 rounded-full bg-popover transition-transform group-data-[state=checked]/switch:translate-x-[calc(100%-2px)]"
					></span>
				</span>
			</DropdownMenu.CheckboxItem>
		{:else if action.enabled}
			<DropdownMenu.Item
				data-action={action.id}
				variant={action.destructive ? "destructive" : "default"}
				aria-keyshortcuts={ariaKeyshortcuts(command(action), {
					scope: "blocks",
				})}
				onSelect={() => onrun(action)}
			>
				{@render row(action)}
			</DropdownMenu.Item>
		{:else}
			<HintTooltip
				label={action.label}
				command={command(action)}
				scope="blocks"
				reason={action.reason ?? undefined}
				side="right"
				immediate
				open={explained === action.id}
			>
				{#snippet child({ props })}
					<DropdownMenu.Item
						{...props}
						data-action={action.id}
						disabled
						focusableWhenDisabled
					>
						{@render row(action)}
					</DropdownMenu.Item>
				{/snippet}
			</HintTooltip>
		{/if}
	{/each}
{/each}
