<script lang="ts">
	import { batchLabelText } from "./card";
	import { uploadOf } from "./uploads.svelte";
	import type { AlbumBlock, MediaKind } from "./batch-outcome";

	type Props = { uploads: string[]; album?: AlbumBlock };
	let { uploads, album = "carousel" }: Props = $props();

	const STOPPED = new Set(["failed", "canceling", "canceled"]);

	const landing = $derived(
		uploads.flatMap((id): MediaKind[] => {
			const upload = uploadOf(id);
			if (!upload || STOPPED.has(upload.state.phase)) return [];
			return [upload.file.type.startsWith("video/") ? "video" : "image"];
		}),
	);
	const text = $derived(batchLabelText(landing, album));
</script>

{#if text}
	<p
		data-upload-batch
		class="mt-4 -mb-2 font-[family-name:var(--font-text)] text-chrome-xs text-muted-foreground"
	>
		{text}
	</p>
{/if}
