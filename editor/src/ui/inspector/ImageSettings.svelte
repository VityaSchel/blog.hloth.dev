<script lang="ts">
	import type { SettingsViewProps } from "./settings-views";
	import { carouselAround } from "../../media/carousel";
	import { missingContent } from "../../nodeviews/states";
	import DisplayAsField from "../DisplayAsField.svelte";
	import ContentField from "../ContentField.svelte";
	import PropFields from "./PropFields.svelte";
	import CarouselItemHeader from "./CarouselItemHeader.svelte";

	const props: SettingsViewProps = $props();
	const inCarousel = $derived(
		(void props.version,
		carouselAround(props.view.state.doc, props.target.pos) !== null),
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
	<PropFields
		view={props.view}
		version={props.version}
		target={props.target}
		slug={props.slug}
	/>
	{#if missingContent(props.target.node)}
		<ContentField
			view={props.view}
			pos={props.target.pos}
			onclose={props.onclose}
		/>
	{/if}
{/if}
