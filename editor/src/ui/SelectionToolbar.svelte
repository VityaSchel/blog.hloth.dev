<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { Toolbar } from "bits-ui";
	import FloatingToolbar from "./FloatingToolbar.svelte";
	import { schema } from "../mdx-doc/schema";
	import Bold from "@lucide/svelte/icons/bold";
	import Italic from "@lucide/svelte/icons/italic";
	import Strikethrough from "@lucide/svelte/icons/strikethrough";
	import Superscript from "@lucide/svelte/icons/superscript";
	import TextStyleMenu from "./TextStyleMenu.svelte";
	import InlineStyleMenu from "./InlineStyleMenu.svelte";
	import LinkPopover from "./LinkPopover.svelte";
	import { Separator } from "../lib/components/ui/separator/index.js";
	import IconButton from "./IconButton.svelte";
	import { menuIconButton } from "../lib/geometry";
	import { inlineCommands, markActive } from "../commands";
	import { insertFootnote, isInFootnotes } from "../footnotes";
	import { cellAt } from "../chrome/tables";
	import type { Rect } from "../chrome/geometry";
	import { codeOnly, inCodeBlock } from "../chrome/convert-steps";

	type Props = {
		view: EditorView;
		version: number;
		anchor: Rect;
		linkRequested: boolean;
		onlinkhandled: () => void;
	};
	const { view, version, anchor, linkRequested, onlinkhandled }: Props =
		$props();

	type Surface = "style" | "inline" | "link";

	const LIFT = 48;
	const EDGE = 8;

	const marks = [
		{ key: "strong", icon: Bold, label: "Bold", shortcut: "⌘B" },
		{ key: "emphasis", icon: Italic, label: "Italic", shortcut: "⌘I" },
		{
			key: "strikethrough",
			icon: Strikethrough,
			label: "Strikethrough",
			shortcut: "⌘⇧X",
		},
	] as const;

	let open = $state<Surface | null>(null);
	let marker = $state<HTMLElement>();

	$effect(() => {
		if (linkRequested) {
			open = "link";
			onlinkhandled();
		}
	});

	const pressed = $derived(
		(void version,
		marks
			.filter((mark) => markActive(view.state, schema.marks[mark.key]))
			.map((mark) => mark.key as string)),
	);
	const hidden = $derived((void version, inCodeBlock(view.state.selection)));
	const plain = $derived((void version, codeOnly(view.state)));
	const footnote = $derived(
		(void version, isInFootnotes(view.state.doc, view.state.selection.from)),
	);
	const inCell = $derived((void version, cellAt(view.state) !== null));
	let side = $state<"top" | "bottom">("top");

	let pinned = $state(false);

	const coversFootnotes = (frame: Element | null | undefined, top: number) => {
		const notes = frame?.querySelector("section[data-footnotes]");
		const box = notes?.getBoundingClientRect();
		return Boolean(box && box.top < top + LIFT && box.bottom > top);
	};

	const belowCoversFootnotes = (frame: Element | null | undefined) => {
		const frameTop = frame?.getBoundingClientRect().top ?? 0;
		const notes = frame?.querySelector("section[data-footnotes]");
		const noteTop = notes?.getBoundingClientRect().top ?? Infinity;
		const top = anchor.top + frameTop;
		return top < noteTop && coversFootnotes(frame, anchor.bottom + frameTop);
	};

	$effect(() => {
		void anchor;
		const frame = marker?.closest(".postkit-frame");
		const check = () => (pinned = belowCoversFootnotes(frame));
		check();
		window.addEventListener("scroll", check, { passive: true });
		return () => window.removeEventListener("scroll", check);
	});

	$effect(() => {
		const rect = anchor;
		const frame = marker?.closest(".postkit-frame");
		const frameTop = frame?.getBoundingClientRect().top ?? 0;
		const room = rect.top - LIFT + frameTop - EDGE;
		if (room >= 0) side = "top";
		else if (!coversFootnotes(frame, rect.bottom + frameTop)) side = "bottom";
		else {
			window.scrollBy({ top: room - 2, behavior: "instant" });
			side = "top";
		}
	});

	const toggleMarks = (next: string[]) => {
		const changed = marks.find(
			(mark) => pressed.includes(mark.key) !== next.includes(mark.key),
		);
		if (!changed) return;
		inlineCommands[changed.key](view.state, view.dispatch, view);
		view.focus();
	};
	const surface = (which: Surface) => ({
		open: open === which,
		onOpenChange: (next: boolean) => (open = next ? which : null),
	});
</script>

<span bind:this={marker} hidden></span>
{#if !hidden}
	<FloatingToolbar
		label="Formatting"
		{anchor}
		frame={() => marker?.closest(".postkit-frame")}
		{side}
		pinned={pinned && side === "top"}
	>
		{#if !footnote && !inCell}
			<TextStyleMenu {view} {version} {side} {...surface("style")} />
			<Separator orientation="vertical" class="mx-1 h-5" />
		{/if}
		<Toolbar.Group
			type="multiple"
			value={pressed}
			onValueChange={toggleMarks}
			class="flex items-center gap-0.5"
		>
			{#each marks as mark (mark.key)}
				<IconButton label={mark.label} shortcut={mark.shortcut}>
					{#snippet trigger(props)}
						<Toolbar.GroupItem
							{...props}
							value={mark.key}
							disabled={plain}
							data-toolbar-item=""
							class="{menuIconButton} hover:bg-accent data-[state=on]:bg-muted"
						>
							<mark.icon size={16} />
						</Toolbar.GroupItem>
					{/snippet}
				</IconButton>
			{/each}
		</Toolbar.Group>
		<InlineStyleMenu {view} {version} {side} {...surface("inline")} />
		<LinkPopover {view} {version} {side} {...surface("link")} />
		{#if !footnote}
			<IconButton label="Footnote">
				{#snippet trigger(props)}
					<Toolbar.Button
						{...props}
						data-toolbar-item=""
						class="{menuIconButton} hover:bg-accent"
						onclick={() => {
							insertFootnote(view.state, view.dispatch);
							view.focus();
						}}
					>
						<Superscript size={16} />
					</Toolbar.Button>
				{/snippet}
			</IconButton>
		{/if}
	</FloatingToolbar>
{/if}
