<script lang="ts">
	import type { ComponentProps } from "svelte";
	import Ellipsis from "@lucide/svelte/icons/ellipsis";
	import ToolButton from "../ui/primitives/ToolButton.svelte";

	const props: ComponentProps<typeof ToolButton> = $props();
</script>

<ToolButton icon={props.command ? undefined : Ellipsis} {...props} />
