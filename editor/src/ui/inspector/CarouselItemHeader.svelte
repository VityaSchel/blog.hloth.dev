<script lang="ts" module>
	let latest = 0;
</script>

<script lang="ts">
	import { onMount, untrack } from "svelte";
	import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
	import ChevronUpIcon from "@lucide/svelte/icons/chevron-up";
	import { Button } from "../../lib/components/ui/button/index.js";
	import ToolButton from "../primitives/ToolButton.svelte";
	import type { SettingsViewProps } from "./settings-views";
	import { inspectorShell } from "./shell-context.svelte";
	import PropFields from "./PropFields.svelte";
	import ProseField from "./fields/ProseField.svelte";
	import ItemCaptionField from "./ItemCaptionField.svelte";
	import { fieldCopy } from "./fields/field-copy";
	import { CODE_NOTE, readText } from "./fields/text-session";
	import { itemAltHint } from "./fields/alt-hint";
	import { namedAttribute } from "./inspector-values";
	import { targetAttributes } from "../../chrome/mark-anchor";
	import type { HistoryHost } from "./fields/field-draft.svelte";
	import { albumAround, albumLabel, GALLERY } from "../../media/carousel";
	import { renderedMedia } from "../../media/rendered-media";
	import { uploadedName } from "../../media/client";
	import { matchesEntry } from "../../commands/run";
	import {
		hasAlt,
		itemRows,
		itemTitle,
		missingAlt,
	} from "../content/carousel-list";
	import { focusAfterShell, takeFocus } from "../content/carousel-focus";
	import { itemActions, itemAlt } from "../content/carousel-item";
	import { captionsInPlace } from "../../chrome/caption-target";

	const { view, version, target, slug, onclose }: SettingsViewProps = $props();

	const ALT = "postkit-field-alt";
	const shell = inspectorShell();
	const own = untrack(() => target);
	const mounted = ++latest;

	const carousel = $derived(
		(void version, albumAround(view.state.doc, own.pos)),
	);
	const index = untrack(() => view.state.doc.resolve(own.pos).index());
	const writer = untrack(() => itemAlt(view, own.pos, index));
	let root = $state<HTMLElement>();
	const album = $derived(albumLabel(carousel?.node));
	const gallery = $derived(carousel?.node.type.name === GALLERY);
	const count = $derived(carousel?.node.childCount ?? 1);
	const rows = $derived(carousel ? itemRows(carousel) : []);
	const others = $derived(
		missingAlt(rows) - (rows[index] && !hasAlt(rows[index]) ? 1 : 0),
	);
	const altProp = $derived(own.spec.props.find((prop) => prop.name === "alt"));
	const copy = $derived(altProp && fieldCopy(own.spec.name, altProp));
	const attributes = $derived((void version, targetAttributes(view, own)));
	const alt = $derived(readText(namedAttribute(attributes, "alt")));
	const name = $derived.by(() => {
		void version;
		const element = view.nodeDOM(own.pos);
		const file = renderedMedia(element instanceof HTMLElement ? element : null);
		const src = rows[index]?.src;
		return (
			(src ? uploadedName(src) : null) ?? file.file ?? rows[index]?.name ?? null
		);
	});
	const before = $derived(
		own.spec.props.filter((prop) => ["src", "poster"].includes(prop.name)),
	);
	const after = $derived(
		own.spec.props.filter(
			(prop) => !["src", "srcHvc1", "poster", "alt"].includes(prop.name),
		),
	);

	let leaving = false;
	const captionless = $derived(
		(void version, captionsInPlace(view.state.doc, own.pos)),
	);
	const { go, toCarousel, moveOut, caption, remove } = itemActions(
		view,
		() => ({ carousel: albumAround(view.state.doc, own.pos), index, root }),
		() => (leaving = true),
	);
	const live = () => mounted === latest && !leaving;
	const commitAlt = (value: string, host?: HistoryHost) => {
		if (live()) writer.commit(value, host);
	};
	const onkeydown = (event: KeyboardEvent) => {
		const delta = matchesEntry(event, "carousel.itemPrev")
			? -1
			: matchesEntry(event, "carousel.itemNext")
				? 1
				: 0;
		if (!delta) return;
		event.preventDefault();
		go(delta);
	};

	onMount(() => {
		const asked = takeFocus("field");
		if (asked) focusAfterShell(() => document.getElementById(asked.id));
	});

	$effect(() => {
		void version;
		untrack(writer.follow);
	});

	$effect(() => {
		if (!shell || !carousel) return;
		return shell.nest({
			title: itemTitle(index, count),
			instance: name ?? undefined,
			backLabel: album,
			back: toCarousel,
			controls,
		});
	});
</script>

{#snippet controls()}
	<ToolButton
		id="postkit-carousel-previous"
		command="carousel.itemPrev"
		scope="carousel-list"
		icon={ChevronUpIcon}
		size="icon-xs"
		disabledReason={index === 0 ? "First item" : undefined}
		onclick={() => go(-1)}
	/>
	<ToolButton
		id="postkit-carousel-next"
		command="carousel.itemNext"
		scope="carousel-list"
		icon={ChevronDownIcon}
		size="icon-xs"
		disabledReason={index === count - 1 ? "Last item" : undefined}
		onclick={() => go(1)}
	/>
{/snippet}

<div
	bind:this={root}
	class="flex flex-col gap-4"
	data-carousel-item-view
	role="none"
	{onkeydown}
>
	<PropFields {view} {version} target={own} {slug} props={before} />
	{#if copy}
		<ProseField
			id={ALT}
			label={copy.label}
			value={alt.value}
			disabled={alt.code}
			multiline
			description={alt.code
				? CODE_NOTE
				: itemAltHint(others, copy.description, index === count - 1)}
			placeholder={copy.placeholder}
			history={() => view}
			onfocus={writer.open}
			onblur={writer.close}
			oncommit={commitAlt}
			onnext={() => go(1)}
		/>
	{/if}
	{#if gallery}
		<ItemCaptionField {view} {version} pos={own.pos} {index} {live} />
	{/if}
	<PropFields {view} {version} target={own} {slug} props={after} />
	<div class="flex flex-wrap gap-2">
		{#if captionless}
			<Button variant="ghost" size="xs" onclick={() => caption(onclose)}>
				Add caption
			</Button>
		{/if}
		<Button variant="ghost" size="xs" onclick={moveOut}>
			Move out of {album.toLowerCase()}
		</Button>
		<Button
			variant="ghost"
			size="xs"
			class="text-destructive hover:text-destructive"
			onclick={remove}
		>
			Remove from {album.toLowerCase()}
		</Button>
	</div>
</div>
