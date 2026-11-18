<script lang="ts">
	import { batchLabelText } from "./card";
	import { uploadOf } from "./uploads.svelte";
	import type { MediaKind } from "./batch-outcome";

	let { uploads }: { uploads: string[] } = $props();

	const STOPPED = new Set(["failed", "canceling", "canceled"]);

	const landing = $derived(
		uploads.flatMap((id): MediaKind[] => {
			const upload = uploadOf(id);
			if (!upload || STOPPED.has(upload.state.phase)) return [];
			return [upload.file.type.startsWith("video/") ? "video" : "image"];
		}),
	);
	const text = $derived(batchLabelText(landing));
</script>

{#if text}
	<p
		data-upload-batch
		class="mt-4 -mb-2 font-[family-name:var(--font-text)] text-chrome-xs text-muted-foreground"
	>
		{text}
	</p>
{/if}
