<script lang="ts">
	import SearchIcon from "@lucide/svelte/icons/search";
	import * as InputGroup from "../../lib/components/ui/input-group/index.js";
	import QueryChip from "../command/QueryChip.svelte";

	type Props = {
		slash: boolean;
		query: string;
		above?: boolean;
		listId: string;
		activeId?: string;
		input?: HTMLInputElement | null;
		value?: string;
		onkeydown: (event: KeyboardEvent) => void;
	};
	let {
		slash,
		query,
		above = false,
		listId,
		activeId,
		input = $bindable(null),
		value = $bindable(""),
		onkeydown,
	}: Props = $props();
</script>

{#if slash}
	<QueryChip {query} {above} />
{:else}
	<InputGroup.Root class="rounded-md">
		<InputGroup.Addon><SearchIcon /></InputGroup.Addon>
		{#if above}
			<InputGroup.Addon class="pr-0 text-chrome-xs">Above</InputGroup.Addon>
		{/if}
		<InputGroup.Input
			bind:ref={input}
			bind:value
			data-slot="command-input"
			role="combobox"
			aria-label="Search blocks and media"
			aria-expanded="true"
			aria-controls={listId}
			aria-autocomplete="list"
			aria-activedescendant={activeId}
			placeholder="Search blocks and media"
			class="text-chrome-sm"
			{onkeydown}
		/>
	</InputGroup.Root>
{/if}
