<script lang="ts">
	import { ignoreOpenTrigger } from "../chrome/pointer-track";
	import type { EditorView } from "prosemirror-view";
	import type { Command } from "prosemirror-state";
	import * as DropdownMenu from "../lib/components/ui/dropdown-menu/index.js";
	import ArrowDown from "@lucide/svelte/icons/arrow-down";
	import ArrowUp from "@lucide/svelte/icons/arrow-up";
	import Copy from "@lucide/svelte/icons/copy";
	import CornerLeftUp from "@lucide/svelte/icons/corner-left-up";
	import SlidersHorizontal from "@lucide/svelte/icons/sliders-horizontal";
	import Code from "@lucide/svelte/icons/code";
	import TextQuote from "@lucide/svelte/icons/text-quote";
	import Trash2 from "@lucide/svelte/icons/trash-2";
	import Plus from "@lucide/svelte/icons/plus";
	import { hasSettings, schema, specForNode } from "../mdx-doc/schema";
	import {
		addCaption,
		deleteBlockAt,
		duplicateBlockAt,
		moveBlock,
		selectBlockAt,
	} from "../chrome/blocks";
	import { styleKeyAt } from "../chrome/convert";
	import { isOpaqueBlock } from "../chrome/source";
	import { definitionAround, revealReference } from "../footnotes";
	import { isWrapper } from "../chrome/block-scope";
	import {
		turnWrapperInto,
		wrapperKey,
		type WrapperKey,
	} from "../chrome/wrapper-commands";
	import { blockTurnInto, wrapperTurnInto } from "../chrome/turn-into";
	import { turnSelectedInto } from "../chrome/block-selection-commands";
	import TurnIntoMenu from "./TurnIntoMenu.svelte";
	import ImageFormMenu from "./ImageFormMenu.svelte";
	import {
		MENU_GAP,
		blockMenuAnchor,
		makeRoomBelow,
		pinnedPadding,
		returnFocus,
		steadyMenuFocus,
	} from "../chrome/menu-placement";

	type Props = {
		view: EditorView;
		pos: number;
		anchor: HTMLElement | null;
		onedit: (pos: number) => void;
		onsource: (pos: number) => void;
		onclose: () => void;
		oninsert?: () => void;
	};
	const { view, pos, anchor, onedit, onsource, onclose, oninsert }: Props =
		$props();

	let content = $state<HTMLElement | null>(null);

	const node = $derived(view.state.doc.nodeAt(pos));
	const spec = $derived(node ? specForNode(node.type.name) : null);
	const opaque = $derived(isOpaqueBlock(node));
	const captionable = $derived(
		node?.type.spec.content === "paragraph?" && node.childCount === 0,
	);
	const definition = $derived(node?.type === schema.nodes.footnoteDefinition);
	const footnote = $derived(definitionAround(view.state.doc.resolve(pos)));
	const inFootnote = $derived(definition || footnote !== null);
	const onlyChild = $derived(view.state.doc.resolve(pos).parent.childCount < 2);
	const convertible = $derived(
		Boolean(node && !spec && !opaque && !inFootnote) &&
			(node?.type === schema.nodes.listItem || Boolean(node?.isTextblock)),
	);
	const currentKey = $derived(styleKeyAt(view.state.doc, pos));
	const run = (command: Command) => {
		view.focus();
		selectBlockAt(pos)(view.state, view.dispatch);
		command(view.state, view.dispatch, view);
		onclose();
		returnFocus(view);
	};

	const wrapper = $derived(
		node && isWrapper(node) && !inFootnote ? node : null,
	);

	const pick = (key: string) => {
		if (wrapper) return run(turnWrapperInto(pos, key as WrapperKey));
		const style = blockTurnInto.find((entry) => entry.key === key);
		if (style) run(turnSelectedInto(style.command));
	};

	const handOff = (open: (pos: number) => void) => () => {
		selectBlockAt(pos)(view.state, view.dispatch);
		open(pos);
		onclose();
	};

	const { wide, below, held } = $derived(blockMenuAnchor(view, pos, anchor));
	const focus = steadyMenuFocus(
		view,
		() => content,
		() => {
			held?.release();
			if (!wide) makeRoomBelow(below, content?.offsetHeight || undefined);
		},
	);
</script>

<DropdownMenu.Content
	bind:ref={content}
	aria-label="Block actions"
	customAnchor={held}
	side="bottom"
	align={wide ? "end" : "start"}
	sideOffset={6}
	collisionPadding={wide ? MENU_GAP : pinnedPadding("bottom")}
	class="w-auto min-w-52"
	onOpenAutoFocus={focus.open}
	onCloseAutoFocus={focus.close}
	onInteractOutside={ignoreOpenTrigger}
>
	{#if footnote !== null}
		<DropdownMenu.Item onSelect={() => run(revealReference(footnote))}>
			<CornerLeftUp size={16} />
			<span class="flex-1 text-left">Go to reference</span>
		</DropdownMenu.Item>
	{:else}
		{#if oninsert}
			<DropdownMenu.Item onSelect={oninsert}>
				<Plus size={16} />
				<span class="flex-1 text-left">Insert below</span>
			</DropdownMenu.Item>
		{/if}
		{#if convertible || wrapper}
			<TurnIntoMenu
				entries={wrapper ? wrapperTurnInto(wrapper) : blockTurnInto}
				value={wrapper ? wrapperKey(wrapper) : currentKey}
				onpick={pick}
			/>
		{/if}
		{#if !inFootnote}
			<ImageFormMenu doc={view.state.doc} {pos} {run} />
		{/if}
		{#if hasSettings(spec)}
			<DropdownMenu.Item onSelect={handOff(onedit)}>
				<SlidersHorizontal size={16} />
				<span class="flex-1 text-left">Settings</span>
			</DropdownMenu.Item>
		{/if}
		{#if opaque}
			<DropdownMenu.Item onSelect={handOff(onsource)}>
				<Code size={16} />
				<span class="flex-1 text-left">Edit source</span>
			</DropdownMenu.Item>
		{/if}
		{#if captionable}
			<DropdownMenu.Item onSelect={() => run(addCaption(pos))}>
				<TextQuote size={16} />
				<span class="flex-1 text-left">Add caption</span>
			</DropdownMenu.Item>
		{/if}
		{#if !definition}
			<DropdownMenu.Item onSelect={() => run(duplicateBlockAt(pos))}>
				<Copy size={16} />
				<span class="flex-1 text-left">Duplicate</span>
			</DropdownMenu.Item>
			{#if !(inFootnote && onlyChild)}
				<DropdownMenu.Item onSelect={() => run(moveBlock(-1, pos))}>
					<ArrowUp size={16} />
					<span class="flex-1 text-left">Move up</span>
				</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={() => run(moveBlock(1, pos))}>
					<ArrowDown size={16} />
					<span class="flex-1 text-left">Move down</span>
				</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.Item
					variant="destructive"
					onSelect={() => run(deleteBlockAt(pos))}
				>
					<Trash2 size={16} />
					<span class="flex-1 text-left">Delete</span>
				</DropdownMenu.Item>
			{/if}
		{/if}
	{/if}
</DropdownMenu.Content>
