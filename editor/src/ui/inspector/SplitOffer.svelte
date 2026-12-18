<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { Button } from "../../lib/components/ui/button/index.js";
	import {
		albumAt,
		albumLabel,
		moveItemOut,
		splitCarousel,
	} from "../../media/carousel";
	import { dropSplitOffer, splitOfferAt } from "./split-offer.svelte";

	type Props = { view: EditorView; version: number; pos: number };
	const { view, version, pos }: Props = $props();

	const offer = $derived((void version, splitOfferAt(view.state.doc, pos)));
	const album = $derived(
		(void version, albumLabel(albumAt(view.state.doc, pos)?.node)),
	);
	const label = $derived(
		offer?.index === undefined
			? "Split into images"
			: `Move out of ${album.toLowerCase()}`,
	);

	const run = () => {
		const carousel = albumAt(view.state.doc, pos);
		if (!offer || !carousel) return;
		const tr =
			offer.index === undefined
				? splitCarousel(view.state, carousel)
				: moveItemOut(view.state, carousel, offer.index);
		dropSplitOffer();
		if (tr) view.dispatch(tr.scrollIntoView());
		view.focus();
	};
</script>

{#if offer}
	<Button variant="outline" size="xs" data-split-offer onclick={run}>
		{label}
	</Button>
{/if}
