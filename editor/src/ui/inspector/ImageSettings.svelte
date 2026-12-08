<script lang="ts">
	import type { SettingsViewProps } from "./settings-views";
	import { albumAround } from "../../media/carousel";
	import { missingContent } from "../../nodeviews/states";
	import { canSitBeside } from "../../chrome/image-side";
	import { Button } from "../../lib/components/ui/button/index.js";
	import { captionFromSettings, offersCaption } from "./image-caption";
	import DisplayAsField from "../DisplayAsField.svelte";
	import PositionField from "./PositionField.svelte";
	import ContentField from "../ContentField.svelte";
	import PropFields from "./PropFields.svelte";
	import CarouselItemHeader from "./CarouselItemHeader.svelte";

	const props: SettingsViewProps = $props();
	const inCarousel = $derived(
		(void props.version,
		albumAround(props.view.state.doc, props.target.pos) !== null),
	);
	const standalone = $derived(
		(void props.version, canSitBeside(props.view.state.doc, props.target.pos)),
	);
	const captionless = $derived(
		(void props.version, offersCaption(props.view.state.doc, props.target.pos)),
	);
</script>

{#if inCarousel}
	{#key props.target.pos}
		<CarouselItemHeader {...props} />
	{/key}
{:else}
	<DisplayAsField
		view={props.view}
		version={props.version}
		pos={props.target.pos}
	/>
	{#if standalone}
		<PositionField
			view={props.view}
			version={props.version}
			target={props.target}
		/>
	{/if}
	<PropFields
		view={props.view}
		version={props.version}
		target={props.target}
		slug={props.slug}
	/>
	{#if captionless}
		<div class="flex flex-wrap gap-2">
			<Button
				variant="ghost"
				size="xs"
				onclick={() =>
					captionFromSettings(props.view, props.target.pos, props.onclose)}
			>
				Add caption
			</Button>
		</div>
	{/if}
	{#if missingContent(props.target.node)}
		<ContentField
			view={props.view}
			pos={props.target.pos}
			onclose={props.onclose}
		/>
	{/if}
{/if}
