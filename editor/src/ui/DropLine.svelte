<script lang="ts">
	import { watchDropLine, type ShownLine } from "../plugins/block-drag";

	let line = $state<ShownLine | null>(null);

	const host = $derived(
		line?.placement.kind === "child"
			? line.placement.item
			: (line?.placement.parent ?? "doc"),
	);
	const index = $derived(
		line?.placement.kind === "sibling" ? line.placement.index : 0,
	);

	$effect(() => watchDropLine((next) => (line = next)));
</script>

{#if line}
	<div
		class="postkit-drop-line"
		aria-hidden="true"
		data-drop-kind={line.placement.kind}
		data-drop-host={host}
		data-drop-index={index}
		data-drop-mode={line.mode}
		style:top="{line.rect.top}px"
		style:left="{line.rect.left}px"
		style:width="{line.rect.right - line.rect.left}px"
		style:height="{line.rect.bottom - line.rect.top}px"
	></div>
{/if}
