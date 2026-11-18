<script lang="ts">
	import { refocusEditor } from "../chrome/menu-placement";
	import type { EditorView } from "prosemirror-view";
	import { Popover } from "bits-ui";
	import PopoverContent from "../lib/components/ui/popover/popover-content.svelte";
	import { Input } from "../lib/components/ui/input/index.js";
	import Check from "@lucide/svelte/icons/check";
	import Link from "@lucide/svelte/icons/link";
	import Unlink from "@lucide/svelte/icons/unlink";
	import { linkInSelection, setLink } from "../commands";
	import {
		documentSections,
		sectionForLink,
		sectionSlug,
	} from "../chrome/sections";
	import { menuIconButton } from "../lib/geometry";
	import IconButton from "./IconButton.svelte";
	import SectionPicker from "./SectionPicker.svelte";

	type Props = {
		view: EditorView;
		version: number;
		side: "top" | "bottom";
		open: boolean;
		onOpenChange: (open: boolean) => void;
	};
	const { view, version, side, open, onOpenChange }: Props = $props();

	let input = $state<HTMLInputElement | null>(null);
	let url = $state("");
	let query = $state("");
	let picker = $state<ReturnType<typeof SectionPicker> | null>(null);

	const current = $derived((void version, linkInSelection(view.state)));
	const sections = $derived(
		(void version, open ? documentSections(view.state.doc) : []),
	);
	const target = $derived(sectionForLink(sections, current));
	const internal = $derived(!url.trim() || url.trim().startsWith("#"));

	$effect(() => {
		if (open) {
			url = current ?? "";
			query = "";
		}
	});

	const apply = (next: string) => {
		setLink(next.trim())(view.state, view.dispatch);
		view.focus();
		onOpenChange(false);
	};
</script>

<Popover.Root {open} {onOpenChange}>
	<IconButton label="Link" shortcut="⌘K" hint={!open}>
		{#snippet trigger(props)}
			<Popover.Trigger
				{...props}
				aria-pressed={Boolean(current)}
				data-toolbar-item=""
				class="{menuIconButton} hover:bg-accent aria-pressed:bg-muted
					data-[state=open]:bg-muted"
			>
				<Link size={16} />
			</Popover.Trigger>
		{/snippet}
	</IconButton>
	<PopoverContent
		role="dialog"
		aria-label="Link"
		{side}
		align="center"
		sideOffset={8}
		class="w-80"
		onOpenAutoFocus={(event) => {
			event.preventDefault();
			input?.focus({ preventScroll: true });
		}}
		onCloseAutoFocus={refocusEditor(view)}
	>
		<form
			class="flex items-center gap-1"
			onsubmit={(event) => {
				event.preventDefault();
				apply(url);
			}}
		>
			<Input
				bind:ref={input}
				bind:value={url}
				type="text"
				inputmode="url"
				spellcheck="false"
				placeholder="https:// or #section"
				aria-label="Link URL"
				class="min-w-0 flex-1"
				onkeydown={(event) => picker?.key(event)}
				oninput={() => (query = url)}
			/>
			<IconButton type="submit" label="Apply link" shortcut="↵">
				<Check size={16} />
			</IconButton>
			{#if current}
				<IconButton
					label="Remove link"
					class="hover:text-destructive"
					onclick={() => apply("")}
				>
					<Unlink size={16} />
				</IconButton>
			{/if}
		</form>
		{#if internal}
			<SectionPicker
				bind:this={picker}
				{sections}
				{query}
				{target}
				pointed={sectionSlug(url.trim())}
				onpick={(slug) => apply(`#${slug}`)}
			/>
		{/if}
	</PopoverContent>
</Popover.Root>
