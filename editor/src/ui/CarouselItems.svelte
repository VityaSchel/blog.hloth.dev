<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { NodeSelection } from "prosemirror-state";
	import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
	import ArrowRightIcon from "@lucide/svelte/icons/arrow-right";
	import ImagePlusIcon from "@lucide/svelte/icons/image-plus";
	import Trash2Icon from "@lucide/svelte/icons/trash-2";
	import ImageIcon from "@lucide/svelte/icons/image";
	import { Button } from "../lib/components/ui/button/index.js";
	import IconButton from "./IconButton.svelte";
	import HintText from "./HintText.svelte";
	import {
		attributeValue,
		jsxAttributes,
		type JsxAttribute,
	} from "../mdx-doc/attributes";
	import {
		carouselAt,
		isBlankItem,
		itemPositions,
		moveItem,
		removeItem,
	} from "../media/carousel";
	import { addToCarousel } from "../media/carousel-chrome";
	import { uploadedName, uploadedThumbnail } from "../media/client";

	type Props = { view: EditorView; version: number; pos: number; slug: string };
	const { view, version, pos, slug }: Props = $props();

	let loads = $state(0);
	$effect(() => {
		void version;
		const root = view.nodeDOM(pos);
		if (!(root instanceof HTMLElement)) return;
		const loaded = () => (loads += 1);
		const observer = new MutationObserver(loaded);
		observer.observe(root, {
			subtree: true,
			childList: true,
			attributeFilter: ["src", "srcset"],
		});
		root.addEventListener("load", loaded, true);
		return () => {
			observer.disconnect();
			root.removeEventListener("load", loaded, true);
		};
	});

	const firstCandidate = (element: Element | null | undefined) =>
		element?.getAttribute("srcset")?.split(",")[0]?.trim().split(/\s+/)[0];

	const thumbnailOf = (dom: Node | null) => {
		if (!(dom instanceof HTMLElement)) return null;
		const image = dom.querySelector("img");
		return (
			image?.currentSrc ||
			firstCandidate(dom.querySelector("picture source")) ||
			firstCandidate(image) ||
			image?.getAttribute("src") ||
			null
		);
	};

	const uploadedThumbnailOf = (attributes: JsxAttribute[]) => {
		const src = attributeValue(attributes, "src");
		return src ? uploadedThumbnail(src) : null;
	};

	const GENERATED = /^(img|video)[0-9a-f]{6,}$/;
	const labelOf = (attributes: JsxAttribute[], fallback: string) => {
		const src = attributeValue(attributes, "src") ?? "";
		const named = src ? uploadedName(src) : null;
		const alt = attributeValue(attributes, "alt");
		return alt || named || (src && !GENERATED.test(src) ? src : fallback);
	};

	const carousel = $derived(
		(void version, void loads, carouselAt(view.state.doc, pos)),
	);
	const rows = $derived(
		carousel
			? carousel.node.children.map((item, index) => {
					const attributes = jsxAttributes(item);
					const at = itemPositions(carousel)[index];
					const dom = view.nodeDOM(at);
					return {
						index,
						blank: isBlankItem(item),
						label: labelOf(attributes, `${item.attrs.name} ${index + 1}`),
						thumbnail: thumbnailOf(dom) ?? uploadedThumbnailOf(attributes),
					};
				})
			: [],
	);

	const move = (index: number, delta: number) => {
		if (!carousel) return;
		const tr = moveItem(view.state, carousel, index, delta);
		if (tr)
			view.dispatch(
				tr.setSelection(NodeSelection.create(tr.doc, carousel.pos)),
			);
	};
	const remove = (index: number) =>
		carousel && view.dispatch(removeItem(view.state, carousel, index));
</script>

<div class="postkit-field" role="group" aria-label="Carousel items">
	<span class="postkit-field-label">Items</span>
	<ol class="m-0 flex list-none flex-col gap-1 p-0">
		{#each rows as row (row.index)}
			<li
				class="flex items-center gap-2 rounded-md py-0.5 pl-1 hover:bg-accent"
			>
				<span
					class="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded bg-muted bg-cover bg-center text-muted-foreground"
					style={row.thumbnail
						? `background-image: url("${row.thumbnail}")`
						: ""}
					aria-hidden="true"
				>
					{#if !row.thumbnail}<ImageIcon class="size-4" />{/if}
				</span>
				<HintText
					hint={row.blank ? undefined : row.label}
					class="min-w-0 flex-1 truncate text-xs"
					>{row.blank ? "Empty slot" : row.label}</HintText
				>
				<IconButton
					size="icon-xs"
					label="Move item {row.index + 1} earlier"
					shortcut="⌥←"
					disabled={row.index === 0}
					onclick={() => move(row.index, -1)}><ArrowLeftIcon /></IconButton
				>
				<IconButton
					size="icon-xs"
					label="Move item {row.index + 1} later"
					shortcut="⌥→"
					disabled={row.index === rows.length - 1}
					onclick={() => move(row.index, 1)}><ArrowRightIcon /></IconButton
				>
				<IconButton
					size="icon-xs"
					label="Remove item {row.index + 1}"
					shortcut="⌫"
					onclick={() => remove(row.index)}><Trash2Icon /></IconButton
				>
			</li>
		{/each}
	</ol>
	<Button
		variant="secondary"
		class="self-start"
		onclick={() => void addToCarousel(view, slug, pos + 1)}
		><ImagePlusIcon />Add images</Button
	>
</div>
