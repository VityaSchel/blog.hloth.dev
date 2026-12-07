<script lang="ts">
	import { cn } from "../../lib/utils";
	import { triggerGlyphs } from "./trigger";

	type Props = { text: string; class?: string };
	const { text, class: className }: Props = $props();
</script>

<span
	data-slot="trigger"
	aria-hidden="true"
	class={cn(
		"shrink-0 font-mono text-chrome-xs whitespace-pre text-muted-foreground!",
		className,
	)}
>
	{triggerGlyphs(text)}
</span>
