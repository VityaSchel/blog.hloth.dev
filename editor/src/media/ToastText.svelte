<script lang="ts">
	type Props = { text: string; name?: string };
	const { text, name }: Props = $props();
</script>

<span class="flex min-w-0 flex-col gap-0.5 whitespace-normal">
	<span
		class="line-clamp-3 [overflow-wrap:anywhere]"
		title={text}
		data-postkit-toast-text>{text}</span
	>
	{#if name}
		<span
			class="truncate text-muted-foreground"
			title={name}
			data-postkit-toast-name>{name}</span
		>
	{/if}
</span>
