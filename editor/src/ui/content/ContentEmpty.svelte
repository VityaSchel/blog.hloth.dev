<script lang="ts" module>
	export type BlankDrag = { text: string; invalid: boolean };
</script>

<script lang="ts">
	import * as Empty from "../../lib/components/ui/empty/index.js";
	import { Input } from "../../lib/components/ui/input/index.js";
	import { Button } from "../../lib/components/ui/button/index.js";
	import Shortcut from "../primitives/Shortcut.svelte";
	import { cn } from "../../lib/utils";
	import { platform } from "../../commands/platform";
	import {
		blankCopyOf,
		type BlankCopy,
		type BlankKind,
	} from "../../nodeviews/states";
	import { LINK_ERROR, parseLink } from "../../chrome/url-check";
	import { BLANK_ICONS } from "./blank-icons";

	type Props = {
		copy?: BlankCopy;
		kind?: BlankKind;
		class?: string;
		selected?: boolean;
		drag?: BlankDrag | null;
		draft?: string;
		invalid?: boolean;
		onaction?: () => void;
		onurl?: (url: string, settings: boolean) => void;
		onsettings?: () => void;
		onleave?: () => void;
	};
	const {
		copy: given,
		kind = "image",
		class: className,
		selected = false,
		drag = null,
		draft = "",
		invalid = false,
		onaction,
		onurl,
		onsettings,
		onleave,
	}: Props = $props();

	const copy = $derived(given ?? blankCopyOf(kind));
	let picked = $state<boolean | null>(null);
	let dragged = $state<BlankDrag | null | undefined>(undefined);
	let typed = $state<string | null>(null);
	let shown = $state<boolean | null>(null);
	let input = $state<HTMLInputElement | null>(null);

	const isSelected = $derived(picked ?? selected);
	const dragState = $derived(dragged === undefined ? drag : dragged);
	const value = $derived(typed ?? draft);
	const link = $derived(parseLink(value));
	const error = $derived((shown ?? invalid) && !link);
	const Icon = $derived(BLANK_ICONS[copy.kind]);
	const id = $props.id();
	const MOD = platform === "mac" ? "Meta" : "Control";
	const KBD = "[&_[data-slot=kbd]]:text-muted-on-background";

	export const setSelected = (next: boolean) => void (picked = next);
	export const setDrag = (next: BlankDrag | null) => void (dragged = next);
	export const focusInput = () => input?.focus();
	export const run = () => (copy.input ? focusInput() : onaction?.());

	const apply = (settings: boolean) => {
		if (link) return onurl?.(link, settings);
		if (settings && !value.trim()) return onsettings?.();
		shown = true;
		input?.focus();
	};

	const keydown = (event: KeyboardEvent) => {
		if (event.isComposing) return;
		if (event.key === "Enter") {
			event.preventDefault();
			apply(event.metaKey || event.ctrlKey);
		} else if (event.key === "Escape") {
			event.preventDefault();
			if (link) apply(false);
			else onleave?.();
		}
	};
</script>

<Empty.Root
	role="group"
	aria-label={`${copy.title}, empty`}
	data-blank-card={copy.kind}
	data-drag={dragState ? (dragState.invalid ? "invalid" : "valid") : undefined}
	class={cn(
		"min-h-28 cursor-default gap-0 rounded-lg border border-dashed border-input p-4 font-sans text-postkit-ink transition-colors hover:bg-postkit-hover",
		dragState &&
			!dragState.invalid &&
			"border-ring bg-postkit-block-preview hover:bg-postkit-block-preview",
		dragState?.invalid && "border-destructive",
		className,
	)}
>
	<Empty.Header class="max-w-md gap-0">
		<Empty.Media class="mb-1 text-muted-on-background">
			<Icon class="size-5" strokeWidth={1.75} aria-hidden="true" />
		</Empty.Media>
		<Empty.Title class="text-chrome-sm font-medium tracking-normal">
			{copy.title}
		</Empty.Title>
		<Empty.Description
			{id}
			class={cn(
				"text-chrome-xs text-muted-on-background",
				dragState?.invalid && "text-destructive",
			)}
		>
			{dragState?.text ?? copy.description}
		</Empty.Description>
	</Empty.Header>
	<Empty.Content class="mt-3 max-w-md gap-1.5">
		{#if copy.input}
			<div class="flex w-full items-center gap-2">
				<Input
					bind:ref={input}
					type="url"
					inputmode="url"
					spellcheck="false"
					autocomplete="off"
					aria-label={`${copy.title} link`}
					aria-describedby={id}
					aria-invalid={error}
					placeholder={copy.placeholder}
					class="h-8 flex-1 bg-background text-chrome-sm focus-ring"
					{value}
					oninput={(event) => {
						typed = event.currentTarget.value;
						shown = null;
					}}
					onblur={() => (shown = value.trim() !== "")}
					onkeydown={keydown}
				/>
				<Button
					class="focus-ring"
					disabled={!link}
					onclick={() => apply(false)}
				>
					{copy.action}
				</Button>
			</div>
			{#if error}
				<div role="alert" class="text-chrome-xs text-destructive">
					{LINK_ERROR}
				</div>
			{/if}
		{:else}
			<Button
				size="xs"
				class="focus-ring"
				aria-describedby={id}
				aria-keyshortcuts={copy.run === "settings"
					? "Enter"
					: `Enter ${MOD}+Enter`}
				onclick={() => onaction?.()}
			>
				{copy.action}
			</Button>
		{/if}
	</Empty.Content>
	<div
		data-blank-hint
		aria-hidden="true"
		class={cn(
			"mt-2 flex items-center gap-1 text-chrome-xs text-muted-on-background",
			!isSelected && "invisible",
		)}
	>
		<Shortcut keys="Enter" class={KBD} />
		{copy.hint}
		{#if copy.run !== "settings"}
			<span aria-hidden="true">·</span>
			<Shortcut keys="Mod-Enter" class={KBD} />
			Settings
		{/if}
	</div>
</Empty.Root>
