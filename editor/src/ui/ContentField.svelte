<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import PlusIcon from "@lucide/svelte/icons/plus";
	import { Button } from "../lib/components/ui/button/index.js";
	import { CONTENT_FIELD } from "../nodeviews/states";
	import { startContent } from "../nodeviews/placeholder";

	type Props = { view: EditorView; pos: number; onclose: () => void };
	const { view, pos, onclose }: Props = $props();

	const start = () => {
		const at = pos;
		onclose();
		startContent(view, at);
	};
</script>

<div class="postkit-field" role="group" aria-labelledby="postkit-content-label">
	<span class="postkit-field-label" id="postkit-content-label">Items</span>
	<Button
		id="postkit-field-{CONTENT_FIELD}"
		type="button"
		variant="secondary"
		class="justify-start"
		onclick={start}
	>
		<PlusIcon />Add a file or link
	</Button>
</div>
