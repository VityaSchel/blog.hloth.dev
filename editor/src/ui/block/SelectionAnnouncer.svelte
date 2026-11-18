<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { watchBlockSelection } from "../../plugins/block-selection-view";
	import { onBlockFeedback } from "../../chrome/block-feedback";
	import {
		announcer,
		deletedMessage,
		selectionMessage,
		TYPING_HINT,
	} from "../../chrome/selection-announcer";

	const { view }: { view: EditorView } = $props();
	let text = $state("");
	const live = announcer((next) => (text = next));
	let last: string | null = null;

	$effect(() => {
		const stopWatching = watchBlockSelection(view, (state) => {
			const message = selectionMessage(state.selection);
			if (message === last) return;
			last = message;
			if (message !== null) live.push(message);
		});
		const stopFeedback = onBlockFeedback(view, (feedback) =>
			live.now(
				feedback.kind === "deleted"
					? deletedMessage(feedback.count)
					: TYPING_HINT,
			),
		);
		return () => {
			stopWatching();
			stopFeedback();
			live.cancel();
		};
	});
</script>

<div
	class="sr-only"
	role="status"
	aria-live="polite"
	aria-atomic="true"
	data-postkit-announcer=""
>
	{text}
</div>
