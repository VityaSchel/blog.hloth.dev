<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import SelectionToolbar from "./SelectionToolbar.svelte";
	import BlockHandle from "./BlockHandle.svelte";
	import InsertPalette from "./insert/InsertPalette.svelte";
	import Inspector from "./Inspector.svelte";
	import SourcePanel from "./SourcePanel.svelte";
	import EmojiPopover from "./EmojiPopover.svelte";
	import SelectionAnnouncer from "./block/SelectionAnnouncer.svelte";
	import TypingHint from "./block/TypingHint.svelte";
	import type { Rect } from "../chrome/geometry";
	import { chromeState } from "../chrome/chrome-state.svelte";
	import { gripRect, slashOrigin } from "../chrome/insert-anchor";
	import type { InsertOrigin } from "../chrome/insert-plan";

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
	const sourcePos = $derived(
		chrome.surface?.kind === "source" ? chrome.surface.pos : null,
	);
</script>

<div class="postkit-chrome">
	<SelectionAnnouncer {view} />
	<TypingHint {view} />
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
		<BlockHandle
			{view}
			hover={chrome.hover}
			{layout}
			pinned={host.pinned}
			surface={host.block?.kind ?? null}
			onopen={(kind, pos) => host.openBlock(kind, pos, "grip")}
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
			onedit={edit}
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
			onedit={edit}
			{onupload}
			onclose={host.closeBlock}
		/>
	{/if}
	{#if chrome.inspectorTarget}
		<Inspector
			{view}
			{version}
			{layout}
			target={chrome.inspectorTarget}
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
