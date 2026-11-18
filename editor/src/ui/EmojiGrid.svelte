<script lang="ts">
	import { emojiManifest } from "blog.hloth.dev-shared/src/emoji-manifest.generated";
	import * as Command from "../lib/components/ui/command/index.js";
	import { cn } from "../lib/utils";
	import { filterEmoji } from "../chrome/palette";

	type Props = {
		current?: string;
		query?: string;
		highlighted?: string;
		onhighlight?: (code: string) => void;
		onpick: (code: string) => void;
	};
	const { current, query, highlighted, onhighlight, onpick }: Props = $props();

	const inline = $derived(query !== undefined);
	const entries = $derived(inline ? filterEmoji(query ?? "") : emojiManifest);
	let input = $state<HTMLInputElement | null>(null);
	let chosen = $derived(highlighted ?? current ?? "");
	$effect(() => input?.focus({ preventScroll: true }));
</script>

<Command.Root
	label="Emoji"
	bind:value={chosen}
	onValueChange={(code) => onhighlight?.(code)}
	shouldFilter={!inline}
	class="w-62"
>
	<div class={cn("relative", inline && "flex h-8 items-center")}>
		{#if inline}
			<span class="px-2 font-mono text-xs text-muted-foreground">:{query}</span>
		{:else}
			<Command.Input
				bind:ref={input}
				placeholder="Filter emoji…"
				aria-label="Filter emoji"
			/>
		{/if}
		<span
			class="pointer-events-none absolute top-0 right-2 flex h-8 items-center font-mono text-xs text-muted-foreground"
			aria-hidden="true"
		>
			{chosen ? `:${chosen}:` : ""}
		</span>
	</div>
	<Command.List aria-label="Emoji" class="grid max-h-72 grid-cols-7 gap-1">
		{#if !inline || !entries.length}
			<Command.Empty forceMount={inline} class="col-span-full py-4"
				>No emoji matches</Command.Empty
			>
		{/if}
		{#each entries as entry (entry.code)}
			<Command.Item
				value={entry.code}
				aria-label={entry.code}
				class={cn(
					"size-8 justify-center p-1 [&_svg]:hidden",
					entry.code === current && "ring-2 ring-ring ring-inset",
				)}
				onmousedown={(event: MouseEvent) => event.preventDefault()}
				onSelect={() => onpick(entry.code)}
			>
				<img
					src="/src/assets/emoji/{entry.file}"
					alt=""
					width="24"
					height="24"
					draggable="false"
				/>
			</Command.Item>
		{/each}
	</Command.List>
</Command.Root>
