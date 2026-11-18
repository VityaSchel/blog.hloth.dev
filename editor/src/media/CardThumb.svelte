<script lang="ts">
	import FileImageIcon from "@lucide/svelte/icons/file-image";
	import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
	import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";

	type Props = { preview: string | null; tone: string };
	const { preview, tone }: Props = $props();
</script>

<span
	aria-hidden="true"
	class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-postkit-hover text-muted-foreground"
>
	{#if tone === "failed"}
		<CircleAlertIcon class="size-4 text-destructive" />
	{:else if tone === "slow"}
		<TriangleAlertIcon class="size-4 text-postkit-warning" />
	{:else if preview}
		<img src={preview} alt="" class="size-full object-cover" />
	{:else}
		<FileImageIcon class="size-5" />
	{/if}
</span>
