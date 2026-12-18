<script lang="ts">
	import { uploadOf } from "./uploads.svelte";

	const { id }: { id: string } = $props();
	const upload = $derived(uploadOf(id));
	const failed = $derived(upload?.state.phase === "failed");
	const label = $derived(
		failed
			? `Couldn't upload ${upload?.name ?? "the image"}`
			: `Uploading ${upload?.name ?? "an image"}`,
	);
</script>

<span
	class="postkit-inline-upload"
	class:is-failed={failed}
	role="img"
	aria-label={label}
	title={label}
></span>
