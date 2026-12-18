<script lang="ts">
	import { Command as CommandPrimitive } from "bits-ui";
	import * as Command from "../lib/components/ui/command/index.js";
	import Hash from "@lucide/svelte/icons/hash";
	import {
		matchSections,
		sectionLabel,
		type Section,
	} from "../chrome/sections";

	type Props = {
		sections: Section[];
		query: string;
		target: Section | undefined;
		pointed: string | null;
		onpick: (slug: string) => void;
	};
	const { sections, query, target, pointed, onpick }: Props = $props();

	let highlighted = $state("");
	let keyed = $state(false);
	let list = $state<CommandPrimitive.Root | null>(null);
	let listbox = $state<HTMLElement | null>(null);

	const matches = $derived(matchSections(sections, query));
	const minDepth = $derived(Math.min(...sections.map((entry) => entry.depth)));

	$effect(() => {
		void query;
		keyed = false;
	});

	$effect(() => {
		const checked = target ? listbox : null;
		if (!checked) return;
		const frame = requestAnimationFrame(() =>
			checked
				.querySelector('[data-checked="true"]')
				?.scrollIntoView({ block: "center" }),
		);
		return () => cancelAnimationFrame(frame);
	});

	export const key = (event: KeyboardEvent) => {
		const delta =
			event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
		if (delta && matches.length) {
			event.preventDefault();
			if (keyed) list?.updateSelectedByItem(delta);
			else highlighted = matches[delta > 0 ? 0 : matches.length - 1].slug;
			keyed = true;
		} else if (event.key === "Enter" && keyed && highlighted) {
			event.preventDefault();
			onpick(highlighted);
		}
	};
</script>

{#if target}
	{@const label = sectionLabel(target, sections)}
	{@const linked = `Links to “${label.text}”`}
	<p
		class="flex min-w-0 items-center gap-1.5 px-2 text-xs text-muted-foreground"
		data-link-section={target.slug}
		title={label.context ? `${linked} in ${label.context}` : linked}
	>
		<Hash class="size-3 shrink-0" />
		<span class="min-w-0 truncate">{linked}</span>
		{#if label.context}
			<span class="min-w-0 truncate">in {label.context}</span>
		{/if}
	</p>
{/if}
<Command.Root
	bind:api={list}
	bind:value={highlighted}
	shouldFilter={false}
	vimBindings={false}
	loop
	label="Section"
	class="border-t border-border pt-1"
>
	<p class="px-2 pt-1 pb-1 text-xs font-medium text-muted-foreground">
		Section
	</p>
	<Command.List bind:ref={listbox} aria-label="Sections" class="max-h-56">
		{#each matches as section (section.slug)}
			<Command.Item
				value={section.slug}
				data-checked={section.slug === pointed}
				class={keyed
					? ""
					: "hover:bg-accent data-selected:bg-transparent hover:data-selected:bg-accent"}
				onmousedown={(event: MouseEvent) => event.preventDefault()}
				onSelect={() => onpick(section.slug)}
			>
				{@const label = sectionLabel(section, sections)}
				<span
					class="flex min-w-0 flex-1 items-baseline gap-1.5"
					style:padding-inline-start="{(section.depth - minDepth) * 8}px"
				>
					<span class="max-w-full shrink-0 truncate">{label.text}</span>
					{#if label.context}
						<span class="min-w-0 truncate text-xs text-muted-foreground">
							{label.context}
						</span>
					{/if}
				</span>
				<span
					class="max-w-24 shrink-0 truncate font-mono text-xs text-muted-foreground"
				>
					#{section.slug}
				</span>
			</Command.Item>
		{:else}
			<p class="px-2 py-1.5 text-xs text-muted-foreground">
				{sections.length ? "No matching section" : "No headings yet"}
			</p>
		{/each}
	</Command.List>
</Command.Root>
