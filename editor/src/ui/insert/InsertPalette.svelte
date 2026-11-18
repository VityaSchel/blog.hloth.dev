<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { Popover as PopoverPrimitive } from "bits-ui";
	import PopoverContent from "../../lib/components/ui/popover/popover-content.svelte";
	import PaletteSearch from "./PaletteSearch.svelte";
	import EmojiGrid from "../EmojiGrid.svelte";
	import PaletteList from "./PaletteList.svelte";
	import PaletteAnnouncer from "./PaletteAnnouncer.svelte";
	import PaletteFooter from "./PaletteFooter.svelte";
	import { paletteState, type PaletteMode } from "./palette-state.svelte";
	import {
		closeOutside,
		describeList,
		markActive,
		revealActive,
		slashKeys,
	} from "./palette-keys";
	import { runInsertable } from "./palette-run";
	import { refocusEditor } from "../../chrome/menu-placement";
	import { ignoreOpenTrigger } from "../../chrome/pointer-track";
	import { frameMeasurable, type Rect } from "../../chrome/geometry";
	import { listCap, listKey } from "../../chrome/palette-list";
	import { placeEmojiAt } from "../../chrome/insert-run";
	import type { InsertOrigin } from "../../chrome/insert-plan";
	import type { Insertable } from "../../chrome/insertables";
	import { dismissTrigger } from "../../plugins/trigger-state";

	type Props = {
		view: EditorView;
		slug: string;
		mode: PaletteMode;
		anchor: Rect;
		origin: () => InsertOrigin;
		query?: string;
		above?: boolean;
		onpicking?: () => void;
		onedit: (pos: number) => void;
		onupload?: (files: File[]) => void;
		onclose: () => void;
	};
	const {
		view,
		slug,
		mode,
		anchor,
		origin,
		query: slashQuery = "",
		above = false,
		onpicking,
		onedit,
		onupload,
		onclose,
	}: Props = $props();
	const handlers = $derived({ onedit, onupload });

	let marker = $state<HTMLElement>();
	let content = $state<HTMLElement | null>(null);
	let input = $state<HTMLInputElement | null>(null);
	let list = $state<HTMLElement | null>(null);
	let typed = $state("");
	let emojiOrigin = $state<InsertOrigin | null>(null);
	const slash = $derived(mode === "slash");
	const query = $derived(slash ? slashQuery : typed);
	const palette = paletteState(
		() => mode,
		() => query,
	);
	const prefix = `postkit-palette-${Math.random().toString(36).slice(2, 8)}`;
	const activeId = $derived(
		palette.active === null ? undefined : `${prefix}-${palette.active}`,
	);

	const customAnchor = frameMeasurable(
		() => anchor,
		() => marker?.closest(".postkit-frame"),
	);

	const roomFor = (rect: DOMRect) =>
		above && !slash ? rect.top : window.innerHeight - rect.bottom;
	const cap = $derived(
		(void anchor,
		listCap(slash, roomFor(customAnchor.getBoundingClientRect()))),
	);

	$effect(() => {
		if (!slash) input?.focus({ preventScroll: true });
	});
	$effect(() => revealActive(list, activeId, palette.keyed));
	$effect(() =>
		content && !slash ? closeOutside(content, onclose) : undefined,
	);

	const close = () => {
		if (slash) dismissTrigger(view, "slash");
		onclose();
	};

	const run = (item: Insertable) => {
		const from = origin();
		if (item.kind === "emoji") {
			onpicking?.();
			emojiOrigin = runInsertable(view, slug, item, from, handlers);
			return;
		}
		onclose();
		runInsertable(view, slug, item, from, handlers);
	};

	$effect(() => {
		if (!slash || emojiOrigin) return;
		const stopKeys = slashKeys(view, {
			hasRows: () => palette.rows.length > 0,
			move: palette.move,
			pick: () => (palette.current ? (run(palette.current), true) : false),
			close,
		});
		const stopDescribing = describeList(view, `${prefix}-list`);
		return () => {
			stopKeys();
			stopDescribing();
		};
	});
	$effect(() => {
		if (slash && !emojiOrigin) markActive(view, activeId);
	});

	const onInputKey = (event: KeyboardEvent) => {
		const key = listKey(event);
		if (key) palette.move(key);
		else if (event.key === "Enter" && palette.current) run(palette.current);
		else if (event.key !== "Tab") return;
		event.preventDefault();
	};
</script>

<span bind:this={marker} hidden></span>
<PopoverPrimitive.Root open onOpenChange={(next) => next || onclose()}>
	<PopoverContent
		bind:ref={content}
		{customAnchor}
		side={above && !slash ? "top" : "bottom"}
		align="start"
		sideOffset={slash ? 4 : 8}
		collisionPadding={16}
		trapFocus={false}
		role="dialog"
		aria-label="Insert"
		data-postkit-palette={mode}
		class="{emojiOrigin
			? 'w-auto'
			: 'w-90'} max-h-(--bits-popover-content-available-height) gap-1 p-1"
		onOpenAutoFocus={(event) => event.preventDefault()}
		onmousedown={(event) => slash && event.preventDefault()}
		onCloseAutoFocus={refocusEditor(view)}
		onInteractOutside={ignoreOpenTrigger}
	>
		{#if emojiOrigin}
			<EmojiGrid
				onpick={(code) => {
					placeEmojiAt(view, emojiOrigin!, code, slash);
					onclose();
				}}
			/>
		{:else}
			<PaletteSearch
				{slash}
				{query}
				{above}
				listId="{prefix}-list"
				{activeId}
				bind:input
				bind:value={typed}
				onkeydown={onInputKey}
			/>
			<PaletteList
				{slash}
				{query}
				groups={palette.groups}
				rows={palette.rows}
				active={palette.active}
				{prefix}
				{cap}
				bind:list
				onhover={palette.hover}
				onrun={run}
			/>
			<PaletteFooter
				verb={palette.current?.verb}
				description={slash ? (palette.current?.description ?? "") : undefined}
				rows={palette.rows.length}
			/>
			{#if slash}
				<PaletteAnnouncer rows={palette.rows} active={palette.active} {query} />
			{/if}
		{/if}
	</PopoverContent>
</PopoverPrimitive.Root>
