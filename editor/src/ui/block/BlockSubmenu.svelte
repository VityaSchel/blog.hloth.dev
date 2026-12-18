<script lang="ts">
	import type { Component } from "svelte";
	import * as DropdownMenu from "../../lib/components/ui/dropdown-menu/index.js";
	import MenuRow from "../primitives/MenuRow.svelte";
	import HintTooltip from "../primitives/HintTooltip.svelte";
	import StyleList from "../menu/StyleList.svelte";
	import FormList from "../menu/FormList.svelte";
	import type { BlockAction } from "../../chrome/block-actions";
	import {
		choiceLabel,
		formChoices,
		styleChoices,
		type SubmenuProps,
	} from "./block-submenu";

	type Props = SubmenuProps & { action: BlockAction; icon: Component };
	const {
		action,
		icon,
		view,
		version,
		target,
		onstyle,
		onform,
		onsplit,
	}: Props = $props();

	const style = $derived(
		(void version,
		action.submenu === "style" ? styleChoices(view, target) : null),
	);
	const form = $derived(
		(void version,
		action.submenu === "form" ? formChoices(view, target) : null),
	);
	const value = $derived(
		style
			? choiceLabel(style.entries, style.value)
			: form?.value
				? choiceLabel(form.entries, form.value)
				: "",
	);

	const focusChecked = (event: Event) => {
		event.preventDefault();
		const root = event.currentTarget as HTMLElement | null;
		const item =
			root?.querySelector<HTMLElement>("[aria-checked='true']") ??
			root?.querySelector<HTMLElement>(
				"[role^='menuitem']:not([data-disabled])",
			);
		item?.focus({ preventScroll: true });
	};
</script>

{#snippet trigger()}
	<MenuRow label={action.label} {icon} {value} submenu />
{/snippet}

{#if !action.enabled}
	<HintTooltip
		label={action.label}
		reason={action.reason ?? undefined}
		side="right"
		immediate
	>
		{#snippet child({ props })}
			<DropdownMenu.Item
				{...props}
				data-action={action.id}
				disabled
				focusableWhenDisabled
			>
				{@render trigger()}
			</DropdownMenu.Item>
		{/snippet}
	</HintTooltip>
{:else}
	<DropdownMenu.Sub>
		<DropdownMenu.SubTrigger data-action={action.id}>
			{@render trigger()}
		</DropdownMenu.SubTrigger>
		<DropdownMenu.SubContent
			aria-label={action.label}
			class="max-h-[min(360px,var(--bits-dropdown-menu-content-available-height))] min-w-56 overflow-y-auto"
			collisionPadding={12}
			onOpenAutoFocus={focusChecked}
		>
			{#if style}
				<StyleList
					entries={style.entries}
					value={style.value}
					onpick={onstyle}
				/>
			{:else if form}
				<FormList
					entries={form.entries}
					value={form.value}
					split={form.split}
					onpick={onform}
					{onsplit}
				/>
			{/if}
		</DropdownMenu.SubContent>
	</DropdownMenu.Sub>
{/if}
