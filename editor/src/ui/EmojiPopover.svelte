<script lang="ts">
	import { refocusEditor } from "../chrome/menu-placement";
	import type { EditorView } from "prosemirror-view";
	import { Popover as PopoverPrimitive } from "bits-ui";
	import PopoverContent from "../lib/components/ui/popover/popover-content.svelte";
	import EmojiGrid from "./EmojiGrid.svelte";
	import type { EmojiAnchor } from "../chrome/anchors";
	import { setComponentAttribute } from "../chrome/component-commands";
	import { frameMeasurable } from "../chrome/geometry";
	import type { CaretPicker, EmojiQuery } from "../plugins/emoji-trigger";

	type Props = {
		view: EditorView;
		onclose: () => void;
	} & (
		| { target: EmojiAnchor; caret?: undefined }
		| { caret: CaretPicker; target?: undefined }
	);
	const { view, target, caret, onclose }: Props = $props();

	let marker = $state<HTMLElement>();
	let live = $state<EmojiQuery | null>(null);
	$effect(() => caret?.state.subscribe((next) => (live = next)));

	const frameAnchor = frameMeasurable(
		() => target?.rect ?? { left: 0, top: 0, right: 0, bottom: 0 },
		() => marker?.closest(".postkit-frame"),
	);
	const customAnchor = {
		getBoundingClientRect: () =>
			caret ? caret.anchor() : frameAnchor.getBoundingClientRect(),
	};

	const replace = (code: string) => {
		if (!target) return;
		setComponentAttribute(target.pos, "icon", {
			kind: "string",
			value: code,
		})(view.state, view.dispatch);
		onclose();
		view.focus();
	};
</script>

<span bind:this={marker} hidden></span>
<PopoverPrimitive.Root open onOpenChange={(next) => next || onclose()}>
	<PopoverContent
		{customAnchor}
		side="bottom"
		align="start"
		sideOffset={8}
		collisionPadding={8}
		trapFocus={false}
		role="dialog"
		aria-label={caret ? "Emoji" : "Replace emoji"}
		class="w-auto"
		onOpenAutoFocus={(event) => event.preventDefault()}
		onmousedown={(event) => caret && event.preventDefault()}
		onCloseAutoFocus={refocusEditor(view)}
	>
		{#if caret}
			{#if live}
				<EmojiGrid
					query={live.query}
					highlighted={live.highlighted}
					onhighlight={caret.highlight}
					onpick={caret.pick}
				/>
			{/if}
		{:else}
			<EmojiGrid current={target?.icon} onpick={replace} />
		{/if}
	</PopoverContent>
</PopoverPrimitive.Root>
