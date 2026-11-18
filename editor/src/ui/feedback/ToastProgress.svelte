<script lang="ts">
	import { Progress } from "../../lib/components/ui/progress/index.js";

	type Props = { text?: string; value?: number };
	const { text = "", value = 0 }: Props = $props();
</script>

<span class="flex min-w-0 flex-col gap-1.5" data-postkit-toast-progress>
	<span class="truncate">{text}</span>
	<Progress value={Math.round(value * 100)} aria-label={text} />
</span>
