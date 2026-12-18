<script lang="ts">
	import FilmIcon from "@lucide/svelte/icons/film";
	import { Button } from "../../../lib/components/ui/button/index.js";
	import FramePicker from "./FramePicker.svelte";
	import type { PickedFrame } from "./frame-player.svelte";
	import { assetView, selectedAssetElement } from "../../../media/replace";
	import { renderedMedia } from "../../../media/rendered-media";
	import { clockOf } from "../../../media/frame-client";
	import { frameName } from "../../../media/frame-view";
	import { applyFramePoster, posterOwner } from "../../../media/frame-apply";
	import {
		forgetFramePoster,
		startFramePoster,
	} from "../../../media/frame-jobs.svelte";

	type Props = {
		slug: string;
		video: string;
		poster: string | undefined;
		fieldKey: string;
		onstart: () => void;
	};
	const { slug, video, poster, fieldKey, onstart }: Props = $props();

	let open = $state(false);
	let url = $state<string | null>(null);
	let button = $state<HTMLElement | null>(null);

	const show = () => {
		url = renderedMedia(selectedAssetElement(), "video", "src").url;
		open = true;
	};

	const pick = ({ index, time, preview }: PickedFrame) => {
		const key = fieldKey;
		onstart();
		const state = assetView()?.state;
		if (!state) return;
		const owner = posterOwner(
			state.doc,
			{ src: video, poster: poster ?? null },
			state.selection.from,
		);
		startFramePoster(
			key,
			{ slug, src: video, poster: owner.poster, index },
			{ name: frameName(index, clockOf(time)), preview },
			(result) => {
				const view = assetView();
				const [identifier] = result.identifiers;
				if (!view || !identifier) return;
				if (identifier === owner.poster) forgetFramePoster(key);
				else if (applyFramePoster(view, owner, identifier))
					forgetFramePoster(key);
			},
		);
	};
</script>

<Button
	bind:ref={button}
	variant="outline"
	size="xs"
	class="self-start"
	aria-haspopup="dialog"
	data-frame-choose
	onclick={show}
>
	<FilmIcon />Choose frame…
</Button>
<FramePicker
	bind:open
	{slug}
	src={video}
	poster={poster ?? null}
	{url}
	onpick={pick}
	onreturn={() => button?.focus({ preventScroll: true })}
/>
