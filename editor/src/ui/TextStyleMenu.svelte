<script lang="ts">
	import { refocusEditor } from "../chrome/menu-placement";
	import type { EditorView } from "prosemirror-view";
	import * as DropdownMenu from "../lib/components/ui/dropdown-menu/index.js";
	import ChevronDown from "@lucide/svelte/icons/chevron-down";
	import { currentStyle, styleByKey, textStyles } from "../chrome/styles";

	type Props = {
		view: EditorView;
		version: number;
		side: "top" | "bottom";
		open: boolean;
		onOpenChange: (open: boolean) => void;
	};
	const { view, version, side, open, onOpenChange }: Props = $props();

	let content = $state<HTMLElement | null>(null);

	const style = $derived((void version, currentStyle(view.state)));

	const pick = (key: string) => {
		styleByKey(key).command(view.state, view.dispatch, view);
		view.focus();
	};
</script>

<DropdownMenu.Root {open} {onOpenChange}>
	<DropdownMenu.Trigger
		aria-label="Text style"
		data-toolbar-item=""
		class="flex h-8 items-center gap-1.5 rounded-md px-1.5 hover:bg-accent
			data-[state=open]:bg-muted"
		onmousedown={(event) => event.preventDefault()}
	>
		<style.icon size={16} />
		<span>{style.label}</span>
		<ChevronDown size={12} />
	</DropdownMenu.Trigger>
	<DropdownMenu.Content
		bind:ref={content}
		aria-label="Text style"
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
		<DropdownMenu.RadioGroup value={style.key} onValueChange={pick}>
			{#each textStyles as entry (entry.key)}
				<DropdownMenu.RadioItem value={entry.key} class="px-2">
					<entry.icon size={16} />
					<span class="flex-1 text-left">{entry.label}</span>
					{#if entry.shortcut}
						<DropdownMenu.Shortcut class="ml-0"
							>{entry.shortcut}</DropdownMenu.Shortcut
						>
					{/if}
					<span class="size-4 shrink-0" aria-hidden="true"></span>
				</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.Content>
</DropdownMenu.Root>
