<script lang="ts">
	import * as AlertDialog from "../lib/components/ui/alert-dialog/index.js";
	import { Badge } from "../lib/components/ui/badge/index.js";
	import { cn } from "../lib/utils";

	type Props = {
		label: string;
		visible: boolean;
		quiet?: boolean;
		external: boolean;
		onload: () => void;
		onkeep: () => void;
	};
	const {
		label,
		visible,
		quiet = false,
		external,
		onload,
		onkeep,
	}: Props = $props();
</script>

<AlertDialog.Root open={external}>
	<AlertDialog.Content escapeKeydownBehavior="ignore">
		<AlertDialog.Header>
			<AlertDialog.Title>File changed on disk</AlertDialog.Title>
			<AlertDialog.Description>
				This file changed on disk while you were editing. Load the disk version,
				or keep yours and overwrite it.
			</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel onclick={onkeep}>Keep mine</AlertDialog.Cancel>
			<AlertDialog.Action onclick={onload}>Load from disk</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>

<Badge
	variant="outline"
	aria-live="polite"
	class={cn(
		"postkit-status h-8 rounded-xl bg-popover px-3 text-xs text-[color:var(--postkit-ink)] shadow-(--postkit-elevation)",
		visible && "is-visible",
		quiet && "is-quiet",
	)}
>
	{label}
</Badge>
