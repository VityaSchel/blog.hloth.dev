<script lang="ts">
	import type { Insertable } from "../../chrome/insertables";
	import { paletteMessage } from "../../chrome/palette-list";
	import { announcer } from "../../chrome/selection-announcer";

	type Props = { rows: Insertable[]; active: string | null; query: string };
	const { rows, active, query }: Props = $props();

	let text = $state("");
	let pending = $state(false);
	const live = announcer((next) => {
		text = next;
		pending = false;
	});
	const label = $derived(
		rows.find((item) => item.id === active)?.label ?? null,
	);

	$effect(() => {
		pending = true;
		live.push(
			paletteMessage(
				rows.map((item) => item.label),
				label,
				query,
			),
		);
	});
	$effect(() => () => live.cancel());
</script>

<div
	class="sr-only"
	role="status"
	aria-live="polite"
	aria-atomic="true"
	data-pending={pending ? "" : undefined}
>
	{text}
</div>
