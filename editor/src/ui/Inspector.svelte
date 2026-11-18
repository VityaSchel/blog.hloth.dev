<script lang="ts">
	import type { ComponentProps } from "svelte";
	import InspectorPanel from "./inspector/InspectorPanel.svelte";

	const props: ComponentProps<typeof InspectorPanel> = $props();
</script>

<InspectorPanel {...props} />
