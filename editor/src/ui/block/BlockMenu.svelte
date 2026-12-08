<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import * as DropdownMenu from "../../lib/components/ui/dropdown-menu/index.js";
	import { ignoreOpenTrigger } from "../../chrome/pointer-track";
	import {
		blockMenuModel,
		type ActionId,
		type BlockAction,
	} from "../../chrome/block-actions";
	import {
		applyForm,
		applyStyle,
		enterBlockMode,
		lastBlockOf,
		runBlockAction,
		splitInto,
	} from "../../chrome/block-menu-run";
	import { menuKeydown } from "../../chrome/menu-keys";
	import {
		MENU_CAP,
		MENU_OFFSET,
		MENU_PADDING,
		snappedOffset,
	} from "../../chrome/menu-position";
	import { menuFocus, pointRect, returnFocus } from "../../chrome/menu-focus";
	import {
		targetPos,
		type Anchor,
		type Origin,
		type Target,
	} from "../../chrome/surfaces";
	import { copyBlocks } from "../../plugins/block-selection-clipboard";
	import { addToCarousel } from "../../media/carousel-chrome";
	import { inGallery } from "../../chrome/caption-target";
	import { ITEM_CAPTION_FIELD } from "../content/item-caption";
	import { focusAfterShell, requestFocus } from "../content/carousel-focus";
	import BlockActionItems from "./BlockActionItems.svelte";

	type Props = {
		view: EditorView;
		version: number;
		target: Target;
		origin: Origin;
		anchor: Anchor;
		grip: HTMLElement | null;
		slug: string;
		onedit: (pos: number) => void;
		onsource: (pos: number) => void;
		oninsert: (pos: number, above: boolean) => void;
		onclose: () => void;
	};
	const {
		view,
		version,
		target,
		origin,
		anchor,
		grip,
		slug,
		onedit,
		onsource,
		oninsert,
		onclose,
	}: Props = $props();

	let content = $state<HTMLElement | null>(null);
	let explained = $state<ActionId | null>(null);
	const model = $derived((void version, blockMenuModel(view.state, target)));
	const point = $derived(anchor === "grip" ? null : anchor);
	const customAnchor = $derived(point ? pointRect(view, point) : grip);
	const sideOffset = $derived(
		(void version,
		point || !grip
			? MENU_OFFSET
			: snappedOffset(grip.getBoundingClientRect().bottom)),
	);

	const settle = () => {
		onclose();
		returnFocus(view);
	};

	const HANDOFF: ActionId[] = [
		"block.insertBelow",
		"block.insertAbove",
		"block.settings",
		"block.source",
		"block.addMedia",
	];

	const toSettings = (action: BlockAction, pos: number) =>
		HANDOFF.includes(action.id) ||
		(action.id === "block.addCaption" && inGallery(view.state.doc, pos));

	const run = (action: BlockAction) => {
		const pos = targetPos(target);
		const handoff = toSettings(action, pos);
		runBlockAction(view, target, action.id, {
			oninsert: (above) =>
				oninsert(above ? pos : lastBlockOf(view.state, target), above),
			onsettings: (at) => {
				onclose();
				onedit(at);
			},
			onsource: (at) => {
				onclose();
				onsource(at);
			},
			onaddmedia: (at) => {
				settle();
				void addToCarousel(view, slug, at + 1);
			},
			oncaption: (at) => {
				onclose();
				requestFocus({ kind: "field", id: ITEM_CAPTION_FIELD });
				onedit(at);
				focusAfterShell(() => document.getElementById(ITEM_CAPTION_FIELD));
			},
		});
		if (!handoff) settle();
	};

	const style = (key: string) => {
		applyStyle(view, target, key);
		settle();
	};

	const keydown = menuKeydown(
		() => model.groups,
		run,
		(action) => (explained = action.id),
	);

	const copy = (event: ClipboardEvent) => {
		const active = content?.ownerDocument.activeElement;
		if (!content || !active || !content.contains(active)) return;
		enterBlockMode(view, target);
		copyBlocks(view, event);
	};

	$effect(() => {
		const root = content;
		if (!root) return;
		const page = root.ownerDocument;
		root.addEventListener("keydown", keydown, true);
		page.addEventListener("copy", copy, true);
		return () => {
			root.removeEventListener("keydown", keydown, true);
			page.removeEventListener("copy", copy, true);
		};
	});

	const focus = menuFocus(
		view,
		() => content,
		() => origin === "hotkey",
	);
</script>

<DropdownMenu.Content
	bind:ref={content}
	aria-label="Block actions"
	data-postkit-block-menu=""
	data-origin={origin}
	{customAnchor}
	side="bottom"
	align="start"
	{sideOffset}
	collisionPadding={MENU_PADDING}
	style="max-height: min({MENU_CAP}px, var(--bits-dropdown-menu-content-available-height))"
	class="w-auto min-w-56"
	onOpenAutoFocus={focus.open}
	onCloseAutoFocus={focus.close}
	onInteractOutside={ignoreOpenTrigger}
	preventScroll={false}
>
	<BlockActionItems
		{model}
		{explained}
		submenu={{
			view,
			version,
			target,
			onstyle: style,
			onform: (form) => {
				applyForm(view, target, form);
				settle();
			},
			onsplit: () => {
				splitInto(view, targetPos(target));
				settle();
			},
		}}
		onrun={run}
	/>
</DropdownMenu.Content>
