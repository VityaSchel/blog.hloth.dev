<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import CheckIcon from "@lucide/svelte/icons/check";
	import {
		convertImageForm,
		imageFormEntries,
		imageHostAt,
		type ImageFormEntry,
	} from "../chrome/image-conversions";

	type Props = { view: EditorView; version: number; pos: number };
	const { view, version, pos }: Props = $props();

	const host = $derived((void version, imageHostAt(view.state.doc, pos)));
	const entries = $derived(host ? imageFormEntries(host) : []);
	const labelId = "postkit-field-display-as-label";

	const pick = (entry: ImageFormEntry) => {
		if (entry.reason || entry.key === host?.form) return;
		convertImageForm(pos, entry.key)(view.state, view.dispatch);
	};
</script>

{#if host}
	<div class="postkit-field" role="radiogroup" aria-labelledby={labelId}>
		<span class="postkit-field-label" id={labelId}>Display as</span>
		<div class="flex flex-col gap-0.5">
			{#each entries as entry (entry.key)}
				{@const checked = entry.key === host.form}
				{@const reasonId = `postkit-display-as-${entry.key}-reason`}
				<button
					type="button"
					role="radio"
					aria-checked={checked}
					aria-label={entry.label}
					aria-disabled={entry.reason !== null}
					aria-describedby={entry.reason ? reasonId : undefined}
					class="flex min-h-8 w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring aria-disabled:cursor-not-allowed aria-disabled:hover:bg-transparent"
					onmousedown={(event) => event.preventDefault()}
					onclick={() => pick(entry)}
				>
					<entry.icon
						size={16}
						class="mt-0.5 shrink-0 {entry.reason ? 'opacity-50' : ''}"
					/>
					<span class="flex min-w-0 flex-1 flex-col">
						<span class={entry.reason ? "opacity-50" : ""}>{entry.label}</span>
						{#if entry.reason}
							<span id={reasonId} class="text-xs text-muted-foreground">
								{entry.reason}
							</span>
						{/if}
					</span>
					<span class="mt-0.5 size-4 shrink-0" aria-hidden="true">
						{#if checked}<CheckIcon size={16} />{/if}
					</span>
				</button>
			{/each}
		</div>
	</div>
{/if}
