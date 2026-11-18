<script lang="ts">
	import type { Command } from "prosemirror-state";
	import type { Node as PmNode } from "prosemirror-model";
	import {
		convertImageForm,
		imageFormEntries,
		imageHostAt,
		type ImageForm,
	} from "../chrome/image-conversions";
	import * as DropdownMenu from "../lib/components/ui/dropdown-menu/index.js";
	import Pilcrow from "@lucide/svelte/icons/pilcrow";

	type Props = { doc: PmNode; pos: number; run: (command: Command) => void };
	const { doc, pos, run }: Props = $props();

	const host = $derived(imageHostAt(doc, pos));
	const entries = $derived(host ? imageFormEntries(host) : []);
</script>

{#if host}
	<DropdownMenu.Sub>
		<DropdownMenu.SubTrigger>
			<Pilcrow size={16} />
			<span class="flex-1 text-left">Turn into</span>
		</DropdownMenu.SubTrigger>
		<DropdownMenu.SubContent
			aria-label="Turn into"
			class="w-auto max-w-72 min-w-52"
		>
			<DropdownMenu.RadioGroup
				value={host.form}
				onValueChange={(key) => run(convertImageForm(pos, key as ImageForm))}
			>
				{#each entries as entry (entry.key)}
					<DropdownMenu.RadioItem
						value={entry.key}
						disabled={entry.reason !== null}
						title={entry.reason ?? undefined}
						aria-label={entry.label}
						aria-describedby={entry.reason
							? `postkit-turn-into-${entry.key}-reason`
							: undefined}
						class="h-auto min-h-8 items-start px-2 data-[disabled]:opacity-100"
					>
						<entry.icon
							size={16}
							class="mt-0.5 {entry.reason ? 'opacity-50' : ''}"
						/>
						<span class="flex flex-1 flex-col text-left">
							<span class={entry.reason ? "opacity-50" : ""}>{entry.label}</span
							>
							{#if entry.reason}
								<span
									id="postkit-turn-into-{entry.key}-reason"
									class="text-xs text-muted-foreground">{entry.reason}</span
								>
							{/if}
						</span>
						<span class="size-4 shrink-0" aria-hidden="true"></span>
					</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.SubContent>
	</DropdownMenu.Sub>
{/if}
