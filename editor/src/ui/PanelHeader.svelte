<script lang="ts">
	import X from "@lucide/svelte/icons/x";
	import IconButton from "./IconButton.svelte";
	import ToolButton from "./primitives/ToolButton.svelte";

	type Props = {
		title: string;
		closeLabel: string;
		closeHint?: string;
		onclose: () => void;
	};
	const { title, closeLabel, closeHint, onclose }: Props = $props();
</script>

<header class="postkit-inspector-head">
	<span>{title}</span>
	{#if closeHint}
		<ToolButton
			label={closeLabel}
			keys="Escape"
			hint={closeHint}
			icon={X}
			side="bottom"
			onclick={onclose}
		/>
	{:else}
		<IconButton
			label={closeLabel}
			side="bottom"
			onmousedown={(event: MouseEvent) => event.preventDefault()}
			onclick={onclose}
		>
			<X size={16} />
		</IconButton>
	{/if}
</header>
