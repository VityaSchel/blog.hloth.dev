<script lang="ts" module>
	export type PreviewStatusView =
		| { state: "missing" }
		| { state: "fetching" }
		| { state: "failed"; message: string };
</script>

<script lang="ts">
	import { Button } from "../../lib/components/ui/button/index.js";
	import { Spinner } from "../../lib/components/ui/spinner/index.js";
	import { cn } from "../../lib/utils";

	type Props = { status: PreviewStatusView; onretry: () => void };
	const { status: given, onretry }: Props = $props();

	let shown = $state<PreviewStatusView | null>(null);
	const status = $derived(shown ?? given);

	export const show = (next: PreviewStatusView) => (shown = next);
</script>

<div
	data-postkit-preview-hint={status.state}
	role={status.state === "failed" ? "alert" : "status"}
	class="mt-1.5 flex min-h-6 items-center gap-1.5 font-text text-chrome-xs text-muted-foreground select-none"
>
	{#if status.state === "fetching"}
		<Spinner class="size-3" role="presentation" aria-hidden="true" />
		<span class="min-w-0">Fetching preview…</span>
	{:else}
		<span
			aria-hidden="true"
			class={cn(
				"size-1.5 shrink-0 rounded-full",
				status.state === "failed" ? "bg-destructive" : "bg-postkit-warning",
			)}
		></span>
		<span class="min-w-0">
			{status.state === "failed"
				? `Couldn't fetch the preview. ${status.message}`
				: "No preview saved yet."}
		</span>
		<Button size="xs" variant="outline" class="ml-1" onclick={onretry}>
			{status.state === "failed" ? "Retry" : "Fetch preview"}
		</Button>
	{/if}
</div>
