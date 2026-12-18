<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import Shortcut from "../primitives/Shortcut.svelte";
	import { onBlockFeedback } from "../../chrome/block-feedback";
	import { hintPlacement, HINT_MS } from "../../chrome/typing-hint";
	import { isBlockSelection } from "../../plugins/block-selection";

	const { view }: { view: EditorView } = $props();
	let at = $state<{ left: number; top: number } | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const hide = () => {
		clearTimeout(timer);
		at = null;
	};

	const show = (pos: number) => {
		const dom = view.nodeDOM(pos);
		if (!(dom instanceof HTMLElement)) return;
		const { selection } = view.state;
		const side =
			isBlockSelection(selection) && selection.headFirst ? "above" : "below";
		at = hintPlacement(dom.getBoundingClientRect(), side, window.innerHeight);
		clearTimeout(timer);
		timer = setTimeout(hide, HINT_MS);
	};

	$effect(() => {
		const stop = onBlockFeedback(view, (feedback) => {
			if (feedback.kind === "hint") show(feedback.pos);
		});
		const host = view.dom.ownerDocument.defaultView;
		const onkey = (event: KeyboardEvent) => {
			if (event.key.length !== 1 || event.metaKey || event.ctrlKey) hide();
		};
		host?.addEventListener("keydown", onkey, true);
		host?.addEventListener("scroll", hide, true);
		return () => {
			stop();
			hide();
			host?.removeEventListener("keydown", onkey, true);
			host?.removeEventListener("scroll", hide, true);
		};
	});
</script>

{#if at}
	<div
		class="fixed z-(--postkit-z-chrome) flex items-center gap-1.5 rounded-full border bg-popover px-3 py-1 text-xs leading-4 text-muted-foreground shadow-md"
		style:left="{at.left}px"
		style:top="{at.top}px"
		data-postkit-typing-hint=""
		aria-hidden="true"
	>
		<Shortcut keys="Enter" />
		<span>to edit</span>
		<span>·</span>
		<Shortcut keys="Escape" />
		<span>back to text</span>
	</div>
{/if}
