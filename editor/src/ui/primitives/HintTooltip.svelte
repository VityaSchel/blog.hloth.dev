<script lang="ts">
	import { flushSync, type Snippet } from "svelte";
	import * as Tooltip from "../../lib/components/ui/tooltip/index.js";
	import type { Scope } from "../../commands/types";
	import { hintDelay } from "./hint-delay";
	import { ariaKeyshortcuts } from "./shortcut";
	import Shortcut from "./Shortcut.svelte";

	type Side = "top" | "bottom" | "left" | "right";
	type Props = {
		id?: string;
		label: string;
		command?: string;
		keys?: string;
		scope?: Scope;
		hint?: string;
		reason?: string;
		side?: Side;
		sideOffset?: number;
		delay?: number;
		immediate?: boolean;
		disabled?: boolean;
		open?: boolean;
		child: Snippet<[{ props: Record<string, unknown> }]>;
	};
	let {
		id: triggerId,
		label,
		command,
		keys,
		scope,
		hint,
		reason,
		side = "top",
		sideOffset = 4,
		delay = hintDelay(),
		immediate = false,
		disabled = false,
		open = $bindable(false),
		child: renderTrigger,
	}: Props = $props();

	const id = $props.id();
	const detail = $derived(reason ?? hint);
	const shortcuts = $derived(ariaKeyshortcuts(command, { scope }));

	$effect(() => {
		if (!open) return;
		const close = () => flushSync(() => (open = false));
		window.addEventListener("keydown", close, true);
		return () => window.removeEventListener("keydown", close, true);
	});
</script>

<Tooltip.Root
	bind:open
	{disabled}
	delayDuration={immediate ? 0 : delay}
	disableHoverableContent
>
	<Tooltip.Trigger id={triggerId}>
		{#snippet child({ props })}
			{@render renderTrigger({
				props: {
					...props,
					"aria-label": label,
					"aria-keyshortcuts": shortcuts,
					"aria-describedby": detail ? `${id}-detail` : undefined,
				},
			})}
		{/snippet}
	</Tooltip.Trigger>
	<Tooltip.Content
		{side}
		{sideOffset}
		escapeKeydownBehavior="defer-otherwise-close"
		aria-hidden="true"
		data-hint-tooltip=""
		collisionPadding={12}
		class="flex-col items-start gap-0.5 px-2 py-1 has-data-[slot=kbd]:pr-2"
	>
		<span class="flex items-center gap-2">
			<span>{label}</span>
			<Shortcut {command} {keys} {scope} />
		</span>
		{#if detail}
			<span data-slot="hint-detail" class="text-background/70">{detail}</span>
		{/if}
	</Tooltip.Content>
</Tooltip.Root>
{#if detail}
	<span id="{id}-detail" class="sr-only">{detail}</span>
{/if}
