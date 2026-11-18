<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import type { ComponentAnchor } from "../../chrome/anchors";
	import { imageHostAt } from "../../chrome/image-conversions";
	import { missingContent } from "../../nodeviews/states";
	import * as Empty from "../../lib/components/ui/empty/index.js";
	import { Kbd } from "../../lib/components/ui/kbd/index.js";
	import FootnoteField from "../FootnoteField.svelte";
	import ContentField from "../ContentField.svelte";
	import DisplayAsField from "../DisplayAsField.svelte";
	import CarouselItems from "../CarouselItems.svelte";
	import PropFields from "./PropFields.svelte";
	import { settingsViewFor } from "./settings-views";

	type Props = {
		view: EditorView;
		version: number;
		target: ComponentAnchor;
		slug: string;
		onclose: () => void;
	};
	const { view, version, target, slug, onclose }: Props = $props();

	const SettingsView = $derived(settingsViewFor(target.spec.name));
	const footnote = $derived(target.node.type.name === "footnoteReference");
	const empty = $derived(
		!target.spec.props.length && !imageHostAt(view.state.doc, target.pos),
	);
</script>

<div
	data-slot="inspector-body"
	data-field-scope
	class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-3"
>
	{#if SettingsView}
		<SettingsView {view} {version} {target} {slug} {onclose} />
	{:else if footnote}
		{#key target.node.attrs.identifier}
			<FootnoteField {view} identifier={String(target.node.attrs.identifier)} />
		{/key}
	{:else}
		<DisplayAsField {view} {version} pos={target.pos} />
		{#if target.node.attrs.name === "Carousel"}
			<CarouselItems {view} {version} pos={target.pos} {slug} />
		{/if}
		<PropFields {view} {version} {target} {slug} />
		{#if missingContent(target.node)}
			<ContentField {view} pos={target.pos} {onclose} />
		{:else if empty}
			<Empty.Root class="gap-1 p-4">
				<Empty.Title class="text-chrome-sm"
					>No settings for this block</Empty.Title
				>
				<Empty.Description class="text-xs">
					<Kbd>Esc</Kbd> to close
				</Empty.Description>
			</Empty.Root>
		{/if}
	{/if}
</div>
