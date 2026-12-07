<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import * as ToggleGroup from "../../lib/components/ui/toggle-group/index.js";
	import HintTooltip from "../primitives/HintTooltip.svelte";
	import type { ComponentAnchor } from "../../chrome/anchors";
	import { commitAttributes, targetAttributes } from "../../chrome/mark-anchor";
	import { galleryLayoutAt, withLayout } from "../../chrome/gallery-layout";

	type Props = { view: EditorView; version: number; target: ComponentAnchor };
	const { view, version, target }: Props = $props();

	const ID = "postkit-field-layout";
	const field = $derived(
		(void version, galleryLayoutAt(view.state.doc, target.pos)),
	);

	const pick = (key: string) => {
		const choice = field?.choices.find((entry) => entry.key === key);
		if (!choice || choice.reason || choice.key === field?.layout) return;
		const current = targetAttributes(view, target);
		commitAttributes(view, target, withLayout(current, choice.key));
	};
</script>

{#if field}
	<div class="flex flex-col gap-1.5" data-gallery-layout>
		<span class="postkit-field-label" id="{ID}-label">Layout</span>
		<ToggleGroup.Root
			id={ID}
			type="single"
			variant="outline"
			class="w-full"
			aria-labelledby="{ID}-label"
			aria-describedby="{ID}-note"
			bind:value={() => field.layout, pick}
		>
			{#each field.choices as { key, label, reason } (key)}
				{#if reason}
					<HintTooltip {label} {reason} immediate>
						{#snippet child({ props })}
							<ToggleGroup.Item
								{...props}
								id="{ID}-{key}"
								value={key}
								aria-disabled="true"
								class="min-w-0 flex-1"
								onmousedown={(event) => event.preventDefault()}
							>
								{label}
							</ToggleGroup.Item>
						{/snippet}
					</HintTooltip>
				{:else}
					<ToggleGroup.Item
						id="{ID}-{key}"
						value={key}
						class="min-w-0 flex-1"
						onmousedown={(event) => event.preventDefault()}
					>
						{label}
					</ToggleGroup.Item>
				{/if}
			{/each}
		</ToggleGroup.Root>
		<span id="{ID}-note" class="text-chrome-xs text-muted-foreground">
			{field.note}
		</span>
	</div>
{/if}
