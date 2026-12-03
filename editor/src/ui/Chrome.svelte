<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { untrack } from "svelte";
	import SelectionToolbar from "./SelectionToolbar.svelte";
	import BlockGutter from "./block/BlockGutter.svelte";
	import InsertPalette from "./insert/InsertPalette.svelte";
	import InspectorPanel from "./inspector/InspectorPanel.svelte";
	import SourcePanel from "./SourcePanel.svelte";
	import EmojiPopover from "./EmojiPopover.svelte";
	import SelectionAnnouncer from "./block/SelectionAnnouncer.svelte";
	import TypingHint from "./block/TypingHint.svelte";
	import DropLine from "./DropLine.svelte";
	import PasteMenu from "./paste/PasteMenu.svelte";
	import type { Rect } from "../chrome/geometry";
	import { chromeState } from "../chrome/chrome-state.svelte";
	import { gripRect, slashOrigin } from "../chrome/insert-anchor";
	import type { InsertOrigin } from "../chrome/insert-plan";
	import { pasteUrlKey } from "../chrome/paste-url";
	import { pasteAnchor } from "../chrome/paste-anchor";

	type Props = {
		view: EditorView;
		version: number;
		layout: number;
		focused: boolean;
		dragging: boolean;
		slug: string;
		frameWidth: number;
		onupload?: (files: File[]) => void;
	};
	const {
		view,
		version,
		layout,
		focused,
		dragging,
		slug,
		frameWidth,
		onupload,
	}: Props = $props();

	const chrome = chromeState(
		view,
		() => version,
		() => layout,
	);
	const { host, edit, clearRequest } = chrome;
	let held = $state<{ anchor: Rect; origin: InsertOrigin } | null>(null);
	const insertAt = $derived(
		host.block?.kind === "insert" && host.pinned && !dragging
			? host.pinned
			: null,
	);
	const liveSlash = () =>
		chrome.slash === null ? null : slashOrigin(view, chrome.slash);
	$effect(() => {
		if (dragging) untrack(host.closeBlock);
	});
	const sourcePos = $derived(
		chrome.surface?.kind === "source" ? chrome.surface.pos : null,
	);
	const paste = $derived((void version, pasteUrlKey.getState(view.state)));
	const pasteRect = $derived(
		(void version,
		void layout,
		paste ? pasteAnchor(view, paste.from, paste.to) : null),
	);
	let inspected = $state<typeof chrome.inspectorTarget>(null);
	$effect.pre(() => {
		if (chrome.inspectorTarget) inspected = chrome.inspectorTarget;
	});
</script>

<div class="postkit-chrome">
	<SelectionAnnouncer {view} />
	<TypingHint {view} />
	<DropLine />
	{#if chrome.text && !dragging}
		<SelectionToolbar
			{view}
			{version}
			anchor={chrome.text}
			linkRequested={chrome.request === "link"}
			onlinkhandled={clearRequest}
		/>
	{/if}
	{#if !chrome.text && !dragging}
		<BlockGutter
			{view}
			{version}
			hover={chrome.hover}
			{layout}
			{slug}
			pinned={host.pinned}
			block={host.block}
			onmenu={(pos, keyboard) =>
				chrome.openMenu(pos, keyboard ? "hotkey" : "grip")}
			oninsert={(pos, above) => host.openBlock("insert", pos, "grip", above)}
			onclose={host.closeBlock}
			onedit={edit}
			onsource={host.source}
		/>
	{/if}
	{#if held || (chrome.slashRect && focused)}
		<InsertPalette
			{view}
			{slug}
			mode="slash"
			anchor={held?.anchor ?? chrome.slashRect!}
			origin={() => held?.origin ?? liveSlash()!}
			query={chrome.slashText}
			onpicking={() =>
				(held = { anchor: chrome.slashRect!, origin: liveSlash()! })}
			{onupload}
			onclose={() => {
				held = null;
				clearRequest();
			}}
		/>
	{/if}
	{#if insertAt}
		<InsertPalette
			{view}
			{slug}
			mode="insert"
			anchor={gripRect(view, insertAt)}
			origin={() => ({ pos: insertAt.pos, above: host.block?.above })}
			above={host.block?.above}
			{onupload}
			onclose={host.closeBlock}
		/>
	{/if}
	{#if paste && pasteRect && focused && !dragging}
		{#key `${paste.from}:${paste.url}`}
			<PasteMenu {view} {paste} anchor={pasteRect} />
		{/key}
	{/if}
	{#if chrome.inspectorTarget && inspected}
		<InspectorPanel
			{view}
			{version}
			{layout}
			target={inspected}
			focus={chrome.surface?.kind === "inspector" && chrome.surface.focus}
			{slug}
			{frameWidth}
			onclose={host.close}
		/>
	{/if}
	{#if sourcePos !== null}
		<SourcePanel
			{view}
			{version}
			pos={sourcePos}
			{frameWidth}
			onclose={host.close}
		/>
	{/if}
	{#if chrome.emoji}
		<EmojiPopover {view} target={chrome.emoji} onclose={chrome.clearEmoji} />
	{/if}
</div>
