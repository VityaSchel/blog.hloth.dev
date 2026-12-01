<script lang="ts">
	import type { SettingsViewProps } from "./settings-views";
	import AlbumSettings from "./CarouselSettings.svelte";

	const props: SettingsViewProps = $props();
</script>

<AlbumSettings {...props} />
