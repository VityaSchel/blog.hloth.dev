<script lang="ts">
	import { onMount } from "svelte";
	import { EditorView } from "prosemirror-view";
	import { Toolbar } from "bits-ui";
	import FloatingToolbar from "../ui/FloatingToolbar.svelte";
	import Italic from "@lucide/svelte/icons/italic";
	import IconButton from "../ui/IconButton.svelte";
	import { menuIconButton } from "../lib/geometry";
	import { markActive } from "../commands";
	import {
		titleSchema,
		titleState,
		titleString,
		toggleEmphasis,
	} from "./title";

	type Props = { title: string; onchange: (title: string) => void };
	const { title, onchange }: Props = $props();

	let wrapper = $state<HTMLDivElement>();
	let element = $state<HTMLHeadingElement>();
	let view = $state<EditorView>();
	let version = $state(0);
	let current = title;

	const blur = () => {
		view?.dom.blur();
		return true;
	};

	const tools = $derived.by(() => {
		void version;
		if (!view || !wrapper || view.state.selection.empty || !view.hasFocus())
			return null;
		const { from, to } = view.state.selection;
		const start = view.coordsAtPos(from);
		const end = view.coordsAtPos(to, -1);
		const frame = wrapper.getBoundingClientRect();
		const center = (start.left + end.left) / 2 - frame.left;
		const top = Math.min(start.top, end.top) - frame.top;
		return {
			anchor: {
				left: center,
				right: center,
				top,
				bottom: top + start.bottom - start.top,
			},
			active: markActive(view.state, titleSchema.marks.emphasis),
		};
	});

	onMount(() => {
		if (!element) return;
		const instance = new EditorView(
			{ mount: element },
			{
				state: titleState(title, blur),
				attributes: { "aria-label": "Title", spellcheck: "true" },
				transformPastedHTML: (html) => html.replace(/<[^>]+>/g, ""),
				handleDOMEvents: {
					blur: () => void (version += 1),
					focus: () => void (version += 1),
				},
				dispatchTransaction(transaction) {
					instance.updateState(instance.state.apply(transaction));
					version += 1;
					if (!transaction.docChanged) return;
					current = titleString(instance.state.doc);
					onchange(current);
				},
			},
		);
		view = instance;
		return () => instance.destroy();
	});

	$effect(() => {
		if (view && title !== current) {
			current = title;
			view.updateState(titleState(title, blur));
		}
	});
</script>

<div class="postkit-title" bind:this={wrapper}>
	<!-- svelte-ignore a11y_missing_content -->
	<h1
		bind:this={element}
		class="one-storey-a leading-tighter line-clamp-3 font-display text-3xl
			font-semibold tracking-tight wrap-anywhere md:text-6xl"
	></h1>
	{#if tools && view}
		<FloatingToolbar
			label="Title formatting"
			anchor={tools.anchor}
			frame={() => wrapper}
		>
			<Toolbar.Group
				type="multiple"
				value={tools.active ? ["italic"] : []}
				onValueChange={() => {
					toggleEmphasis(view!.state, view!.dispatch);
					view!.focus();
				}}
			>
				<IconButton label="Italic" shortcut="⌘I">
					{#snippet trigger(props)}
						<Toolbar.GroupItem
							{...props}
							value="italic"
							class="{menuIconButton} hover:bg-accent data-[state=on]:bg-muted"
						>
							<Italic size={16} />
						</Toolbar.GroupItem>
					{/snippet}
				</IconButton>
			</Toolbar.Group>
		</FloatingToolbar>
	{/if}
</div>
