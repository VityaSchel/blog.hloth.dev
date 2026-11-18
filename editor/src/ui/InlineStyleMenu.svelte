<script lang="ts">
	import { refocusEditor } from "../chrome/menu-placement";
	import type { EditorView } from "prosemirror-view";
	import * as DropdownMenu from "../lib/components/ui/dropdown-menu/index.js";
	import ChevronDown from "@lucide/svelte/icons/chevron-down";
	import Code from "@lucide/svelte/icons/code";
	import X from "@lucide/svelte/icons/x";
	import IconButton from "./IconButton.svelte";
	import {
		activeInlineStyle,
		inlineStyles,
		setInlineStyle,
		type InlineStyleKey,
	} from "../chrome/inline-styles";

	type Props = {
		view: EditorView;
		version: number;
		side: "top" | "bottom";
		open: boolean;
		onOpenChange: (open: boolean) => void;
	};
	const { view, version, side, open, onOpenChange }: Props = $props();

	let content = $state<HTMLElement | null>(null);

	const active = $derived((void version, activeInlineStyle(view.state)));
	const Glyph = $derived(active?.icon ?? Code);

	const apply = (key: InlineStyleKey | null) => {
		setInlineStyle(key)(view.state, view.dispatch);
		view.focus();
	};
</script>

<DropdownMenu.Root {open} {onOpenChange}>
	<IconButton
		label={active ? active.label : "Code, highlight or key"}
		hint={!open}
	>
		{#snippet trigger(props)}
			<DropdownMenu.Trigger
				{...props}
				aria-label="Inline style"
				data-toolbar-item=""
				class="flex h-8 items-center gap-1 rounded-md px-1.5 hover:bg-accent
					data-[state=open]:bg-muted"
			>
				<Glyph size={16} />
				<ChevronDown size={12} />
			</DropdownMenu.Trigger>
		{/snippet}
	</IconButton>
	<DropdownMenu.Content
		bind:ref={content}
		aria-label="Inline style"
		{side}
		align="center"
		sideOffset={8}
		class="w-auto min-w-52"
		onOpenAutoFocus={(event) => {
			event.preventDefault();
			content
				?.querySelector<HTMLElement>('[role="menuitemradio"]')
				?.focus({ preventScroll: true });
		}}
		onCloseAutoFocus={refocusEditor(view)}
	>
		<DropdownMenu.RadioGroup
			value={active?.key ?? ""}
			onValueChange={(key) => apply(key as InlineStyleKey)}
		>
			{#each inlineStyles as style (style.key)}
				<DropdownMenu.RadioItem value={style.key} class="px-2">
					<style.icon size={16} />
					<span class="postkit-inline-preview article-content flex-1 text-left">
						<svelte:element this={style.key} class="postkit-inline-style"
							>{style.label}</svelte:element
						>
					</span>
					{#if style.shortcut}
						<DropdownMenu.Shortcut class="ml-0"
							>{style.shortcut}</DropdownMenu.Shortcut
						>
					{/if}
					<span class="size-4 shrink-0" aria-hidden="true"></span>
				</DropdownMenu.RadioItem>
			{/each}
			{#if active}
				<DropdownMenu.Item class="px-2" onSelect={() => apply(null)}>
					<X size={16} />
					<span class="flex-1 text-left">Remove</span>
					<span class="size-4 shrink-0" aria-hidden="true"></span>
				</DropdownMenu.Item>
			{/if}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>
