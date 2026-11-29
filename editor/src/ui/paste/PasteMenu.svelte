<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { Popover as PopoverPrimitive } from "bits-ui";
	import PopoverContent from "../../lib/components/ui/popover/popover-content.svelte";
	import PasteRows from "./PasteRows.svelte";
	import { CommandFooter } from "../primitives";
	import { cn } from "../../lib/utils";
	import { frameMeasurable, type Rect } from "../../chrome/geometry";
	import { refocusEditor } from "../../chrome/menu-placement";
	import { describeList, markActive, slashKeys } from "../insert/palette-keys";
	import {
		applyPaste,
		replacesParagraph,
		type PasteChoice,
		type PastedUrl,
	} from "../../chrome/paste-url";
	import {
		belowWhat,
		pasteMessage,
		pasteRows,
		stepPaste,
	} from "../../chrome/paste-rows";

	type Props = { view: EditorView; paste: PastedUrl; anchor: Rect };
	const { view, paste, anchor }: Props = $props();

	let marker = $state<HTMLElement>();
	let active = $state<PasteChoice | null>(null);
	const prefix = `postkit-paste-${Math.random().toString(36).slice(2, 8)}`;
	const below = $derived(
		replacesParagraph(view.state, paste)
			? null
			: belowWhat(view.state.doc.resolve(paste.from).node(1).type.name),
	);
	const rows = $derived(pasteRows(paste.url, paste.choices, below));
	const current = $derived(rows.find((row) => row.id === active));
	const activeId = $derived(active ? `${prefix}-${active}` : undefined);

	const customAnchor = frameMeasurable(
		() => anchor,
		() => marker?.closest(".postkit-frame"),
	);

	const apply = (choice: PasteChoice) => {
		const tr = applyPaste(view.state, paste, choice);
		if (tr) view.dispatch(tr);
		view.focus();
	};
	const dismiss = () => apply("link");

	$effect(() =>
		slashKeys(view, {
			hasRows: () => true,
			move: (key) => {
				if (key === "next" || key === "previous")
					active = stepPaste(paste.choices, active, key);
			},
			pick: () => (active ? (apply(active), true) : false),
			close: dismiss,
		}),
	);
	$effect(() => describeList(view, `${prefix}-list`));
	$effect(() => markActive(view, activeId));
</script>

<span bind:this={marker} hidden></span>
<PopoverPrimitive.Root open onOpenChange={(next) => next || dismiss()}>
	<PopoverContent
		{customAnchor}
		side="bottom"
		align="start"
		sideOffset={4}
		collisionPadding={16}
		trapFocus={false}
		role="dialog"
		aria-label="Paste as"
		data-postkit-paste-menu=""
		class="max-h-(--bits-popover-content-available-height) gap-1 p-1"
		onOpenAutoFocus={(event) => event.preventDefault()}
		onmousedown={(event) => event.preventDefault()}
		onCloseAutoFocus={refocusEditor(view)}
	>
		<PasteRows
			{rows}
			{active}
			{prefix}
			onhover={(id) => (active = id)}
			onpick={apply}
		/>
		<div class="contents text-chrome-xs">
			<CommandFooter
				verb={current?.verb}
				class={cn("-mx-1 -mb-1", !current && "[&_[data-hint=navigate]]:hidden")}
			/>
		</div>
		<div class="sr-only" role="status" aria-live="polite" aria-atomic="true">
			{pasteMessage(rows, active)}
		</div>
	</PopoverContent>
</PopoverPrimitive.Root>
