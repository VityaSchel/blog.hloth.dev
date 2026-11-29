<script lang="ts">
	import type { SettingsViewProps } from "./settings-views";
	import AlbumSettings from "./CarouselSettings.svelte";
	import PropFields from "./PropFields.svelte";

	const props: SettingsViewProps = $props();
</script>

<AlbumSettings {...props} />
<PropFields
	view={props.view}
	version={props.version}
	target={props.target}
	slug={props.slug}
/>
