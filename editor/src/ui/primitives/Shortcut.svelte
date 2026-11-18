<script lang="ts">
	import type { Platform } from "blog.hloth.dev-shared/src/shortcut-format";
	import { Kbd, KbdGroup } from "../../lib/components/ui/kbd/index.js";
	import { platform as detected } from "../../commands/platform";
	import type { Scope } from "../../commands/types";
	import { cn } from "../../lib/utils";
	import { chordKeys, formatKeys } from "./shortcut";

	type Props = {
		command?: string;
		keys?: string;
		scope?: Scope;
		all?: boolean;
		platform?: Platform;
		class?: string;
	};
	const {
		command,
		keys,
		scope,
		all = false,
		platform = detected,
		class: className,
	}: Props = $props();

	const steps = $derived(
		keys?.trim().includes(" ")
			? keys
					.trim()
					.split(/\s+/)
					.map((chord) => formatKeys(chord, platform))
			: null,
	);
	const chords = $derived(
		(keys ? [keys] : chordKeys(command, { scope, all, platform })).map(
			(chord) => formatKeys(chord, platform),
		),
	);
</script>

{#if steps}
	<KbdGroup
		data-slot="shortcut"
		aria-hidden="true"
		class={cn("shrink-0", className)}
	>
		{#each steps as step, index (index)}
			{#if index}<span class="text-chrome-xs">then</span>{/if}
			<Kbd>{step}</Kbd>
		{/each}
	</KbdGroup>
{:else if chords.length}
	<span
		data-slot="shortcut"
		aria-hidden="true"
		class={cn("inline-flex shrink-0 items-center gap-1", className)}
	>
		<Kbd>{chords[0]}</Kbd>
		{#each chords.slice(1) as chord (chord)}
			<span class="text-chrome-xs text-muted-foreground">also</span>
			<Kbd>{chord}</Kbd>
		{/each}
	</span>
{/if}
