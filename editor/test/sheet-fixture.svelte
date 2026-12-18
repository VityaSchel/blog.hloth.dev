<script lang="ts">
	import * as Sheet from "../src/lib/components/ui/sheet/index.js";

	let {
		open = $bindable(true),
		modal = false,
	}: { open?: boolean; modal?: boolean } = $props();
</script>

<input id="outside" />
<Sheet.Root bind:open>
	<Sheet.Content {modal} class="test-sheet">
		<Sheet.Header>
			<Sheet.Title>Image · f0a77f26.avif</Sheet.Title>
		</Sheet.Header>
		<input id="first-field" />
	</Sheet.Content>
</Sheet.Root>
