<script lang="ts">
	import { untrack } from "svelte";
	import { bindEditorEvents } from "../src/lifecycle";

	const { host }: { host: HTMLElement } = $props();
	let focused = $state(true);
	let removing = $state(false);
	const detach = untrack(() =>
		bindEditorEvents(host, {
			focus: (value) => (focused = value),
			drag: () => undefined,
			layout: () => undefined,
			save: () => undefined,
		}),
	);
	const shown = $derived.by(() => {
		if (removing) host.dispatchEvent(new FocusEvent("blur"));
		return removing;
	});
	$effect(() => detach);
</script>

<button type="button" onclick={() => (removing = true)}>Remove</button>
<p data-removing={shown}>{focused}</p>
