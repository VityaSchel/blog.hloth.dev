<script lang="ts">
	import { onMount } from "svelte";
	import type { EditorView } from "prosemirror-view";
	import * as ToggleGroup from "../../lib/components/ui/toggle-group/index.js";
	import {
		albumSwitch,
		convertImageForm,
		type AlbumForm,
	} from "../../chrome/image-conversions";
	import {
		focusAfterShell,
		requestFocus,
		takeFieldIn,
	} from "../content/carousel-focus";

	type Props = { view: EditorView; version: number; pos: number };
	const { view, version, pos }: Props = $props();

	const ID = "postkit-field-display-as";
	const choice = $derived((void version, albumSwitch(view.state.doc, pos)));
	const segment = (form: AlbumForm) => `${ID}-${form}`;

	const pick = (form: string) => {
		const next = choice?.entries.find(({ key }) => key === form)?.key;
		if (!next || next === choice?.form) return;
		if (document.activeElement?.closest(`#${ID}`))
			requestFocus({ kind: "field", id: segment(next) });
		convertImageForm(pos, next)(view.state, view.dispatch);
	};

	onMount(() => {
		const asked = takeFieldIn(ID);
		if (asked) focusAfterShell(() => document.getElementById(asked));
	});
</script>

{#if choice}
	<div class="flex flex-col gap-1.5" data-album-display>
		<span class="postkit-field-label" id="{ID}-label">Display as</span>
		<ToggleGroup.Root
			id={ID}
			type="single"
			variant="outline"
			class="w-full"
			aria-labelledby="{ID}-label"
			aria-describedby="{ID}-note"
			bind:value={() => choice.form, pick}
		>
			{#each choice.entries as { key, label } (key)}
				<ToggleGroup.Item
					id={segment(key)}
					value={key}
					class="min-w-0 flex-1"
					onmousedown={(event) => event.preventDefault()}
				>
					{label}
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
		<span id="{ID}-note" class="text-chrome-xs text-muted-foreground">
			{choice.note}
		</span>
	</div>
{/if}
