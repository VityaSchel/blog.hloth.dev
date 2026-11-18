<script lang="ts">
	import { tick, untrack } from "svelte";
	import type { EditorView } from "prosemirror-view";
	import { Portal } from "bits-ui";
	import * as Sheet from "../../lib/components/ui/sheet/index.js";
	import type { ComponentAnchor } from "../../chrome/anchors";
	import { targetAttributes, targetElement } from "../../chrome/mark-anchor";
	import { requestChrome } from "../../plugins/chrome";
	import { renderedMedia } from "../../media/media-meta";
	import { flushDrafts } from "./fields/field-draft.svelte";
	import { regionHint } from "../regions/region-hint";
	import InlineStatus from "../feedback/InlineStatus.svelte";
	import InspectorHeader from "./InspectorHeader.svelte";
	import InspectorBody from "./InspectorBody.svelte";
	import PeekBar from "./PeekBar.svelte";
	import SplitOffer from "./SplitOffer.svelte";
	import { inspectorIcon } from "./inspector-icons";
	import { inspectorTitle } from "./inspector-title";
	import { provideInspectorShell } from "./shell-context.svelte";
	import {
		focusInto,
		frameTicks,
		measurePlacement,
		onNarrowed,
		trackInset,
	} from "./inspector-frame.svelte";
	import { panelKeydown, peekKeydown, selectTarget } from "./inspector-keys";
	import { focusTracker, keepAcrossRetarget } from "./inspector-carry";

	type Props = {
		view: EditorView;
		version: number;
		layout: number;
		target: ComponentAnchor;
		slug: string;
		frameWidth?: number;
		focus?: boolean;
		onclose: () => void;
	};
	const {
		view,
		version,
		layout,
		target,
		slug,
		frameWidth = 0,
		focus = false,
		onclose,
	}: Props = $props();

	const shell = provideInspectorShell();
	const ticks = frameTicks(view);
	const titleId = `postkit-inspector-title-${Math.random().toString(36).slice(2, 8)}`;
	const closeHint = regionHint();
	const tracker = focusTracker(() => !closing && requestChrome(view, "reveal"));
	let expanded = $state(tracker.carry?.expanded ?? false);
	let closing = false;
	let panel = $state<HTMLElement | null>(null);
	let panelHeight = $state(0);

	const element = $derived(
		(void version, void layout, targetElement(view, target)),
	);
	const placement = $derived(
		(void ticks(),
		void frameWidth,
		measurePlacement(view, element, panelHeight)),
	);
	const sheet = $derived(placement.form === "sheet");
	const title = $derived.by(() => {
		void version;
		const attributes = targetAttributes(view, target);
		const file = element ? renderedMedia(element).file : null;
		return inspectorTitle(target.spec, target.node, attributes, file);
	});
	const nested = $derived(shell.nested);
	const Icon = $derived(inspectorIcon(target.spec.name, target.node.type.name));

	const reveal = async (field: string | null) => {
		expanded = true;
		await tick();
		requestAnimationFrame(
			() => panel && focusInto(panel, target.node, element, sheet, field),
		);
	};
	const expand = () => reveal(null);

	const backToBlock = () => {
		tracker.forget();
		selectTarget(view, target.pos);
		requestChrome(view, "reveal");
	};

	const leave = () => {
		flushDrafts();
		expanded = false;
		if (sheet) return backToBlock();
		closing = true;
		selectTarget(view, target.pos);
		onclose();
	};

	$effect(() => {
		if (focus) untrack(expand);
	});
	const reopen = () => (expanded = true);
	onNarrowed(() => placement.form, reopen);
	keepAcrossRetarget(tracker, () => ({ expanded, closing, panel }), reveal);

	$effect(() => {
		const root = panel;
		if (root && sheet) return trackInset(root);
	});

	const onkeydown = panelKeydown(() => shell.back(), leave, backToBlock);
	const onpeekkey = peekKeydown(backToBlock);
</script>

{#snippet split()}
	<SplitOffer {view} {version} pos={target.pos} />
{/snippet}

{#snippet status()}
	<InlineStatus />
{/snippet}

{#snippet content(form: "side" | "sheet")}
	<InspectorHeader
		icon={Icon}
		label={nested?.title ?? title.label}
		instance={nested ? (nested.instance ?? null) : title.instance}
		{titleId}
		{form}
		back={nested ? { label: nested.backLabel, onback: nested.back } : null}
		controls={nested?.controls}
		{split}
		{status}
		{closeHint}
		onclose={leave}
	/>
	<InspectorBody {view} {version} {target} {slug} onclose={leave} />
{/snippet}

{#if !sheet}
	{#if placement.form === "side"}
		<Portal>
			<div
				bind:this={panel}
				bind:offsetHeight={panelHeight}
				role="dialog"
				tabindex="-1"
				aria-modal="false"
				aria-label="{target.spec.label} settings"
				aria-describedby={titleId}
				data-postkit-inspector="side"
				data-focus-region="inspector"
				class="fixed z-(--postkit-z-panel) flex flex-col overflow-hidden rounded-xl bg-popover text-chrome-sm text-postkit-ink shadow-(--postkit-elevation) ring-1 ring-border"
				style="left: {placement.left}px; top: {placement.top}px; width: {placement.width}px; max-height: {placement.maxHeight}px"
				{onkeydown}
				onfocusin={tracker.focusin}
				onfocusout={tracker.focusout}
			>
				{@render content("side")}
			</div>
		</Portal>
	{/if}
{:else if expanded}
	<Sheet.Root open={true}>
		<Sheet.Content
			bind:ref={panel}
			side="bottom"
			aria-label="{target.spec.label} settings"
			aria-describedby={titleId}
			data-postkit-inspector="sheet"
			data-focus-region="inspector"
			escapeKeydownBehavior="ignore"
			class="overflow-hidden"
			{onkeydown}
			onfocusin={tracker.focusin}
			onfocusout={tracker.focusout}
		>
			{@render content("sheet")}
		</Sheet.Content>
	</Sheet.Root>
{:else}
	<Portal>
		<PeekBar
			bind:ref={panel}
			icon={Icon}
			label={title.label}
			instance={title.instance}
			{titleId}
			{split}
			{status}
			onexpand={expand}
			onkeydown={onpeekkey}
		/>
	</Portal>
{/if}
