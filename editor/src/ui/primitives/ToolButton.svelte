<script lang="ts">
	import type { Component, Snippet } from "svelte";
	import { mergeProps, Toolbar } from "bits-ui";
	import { Button } from "../../lib/components/ui/button/index.js";
	import { Toggle } from "../../lib/components/ui/toggle/index.js";
	import type { Scope } from "../../commands/types";
	import HintTooltip from "./HintTooltip.svelte";
	import { commandEntry } from "./shortcut";
	import { swallowWhen, toolButtonClass, type ToolSize } from "./tool-button";

	type Side = "top" | "bottom" | "left" | "right";
	type Props = {
		command?: string;
		scope?: Scope;
		label?: string;
		keys?: string;
		icon?: Component;
		pressed?: boolean;
		onPressedChange?: (pressed: boolean) => void;
		disabledReason?: string;
		hint?: string;
		size?: ToolSize;
		side?: Side;
		toolbarItem?: boolean;
		ref?: HTMLElement | null;
		id?: string;
		class?: string;
		onclick?: (event: MouseEvent) => void;
		children?: Snippet;
		[attribute: `aria-${string}` | `data-${string}`]: unknown;
	};
	let {
		command,
		scope,
		label,
		keys,
		icon,
		pressed,
		onPressedChange,
		disabledReason,
		hint,
		size = "icon",
		side = "top",
		toolbarItem = false,
		ref = $bindable(null),
		id,
		onclick,
		class: className,
		children,
		...rest
	}: Props = $props();

	const entry = $derived(commandEntry(command, scope));
	const name = $derived(label ?? entry?.label ?? command ?? "");
	const Icon = $derived(icon ?? entry?.icon);
	const blocked = () => Boolean(disabledReason);
	const classes = $derived(toolButtonClass(size, className));
	const own = $derived({
		...rest,
		"data-slot": "tool-button",
		"aria-disabled": disabledReason ? ("true" as const) : undefined,
		onclick: swallowWhen(blocked, (event: MouseEvent) => {
			onclick?.(event);
			if (toolbarItem && pressed !== undefined) onPressedChange?.(!pressed);
		}),
	});
	const attributes = (props: Record<string, unknown>): object =>
		mergeProps(props, own);
	const toggled = (next: boolean) => {
		if (!blocked()) onPressedChange?.(next);
	};
</script>

{#snippet content()}
	{#if children}{@render children()}{:else if Icon}<Icon />{/if}
{/snippet}

<HintTooltip
	{id}
	label={name}
	{command}
	{keys}
	{scope}
	{hint}
	reason={disabledReason}
	{side}
>
	{#snippet child({ props })}
		{#if toolbarItem}
			<Toolbar.Button
				bind:ref
				{...attributes(props)}
				aria-pressed={pressed}
				data-state={pressed === undefined ? undefined : pressed ? "on" : "off"}
				class={classes}
			>
				{@render content()}
			</Toolbar.Button>
		{:else if pressed !== undefined}
			<Toggle
				bind:ref
				{...attributes(props)}
				{pressed}
				onPressedChange={toggled}
				class={classes}
			>
				{@render content()}
			</Toggle>
		{:else}
			<Button
				bind:ref
				{...attributes(props)}
				variant="ghost"
				size={size === "icon" ? "icon" : "icon-xs"}
				class={classes}
			>
				{@render content()}
			</Button>
		{/if}
	{/snippet}
</HintTooltip>
