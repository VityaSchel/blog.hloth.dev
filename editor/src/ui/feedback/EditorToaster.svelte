<script lang="ts">
	import { Toaster } from "../../lib/components/ui/sonner/index.js";
	import { TOASTER } from "../../feedback/toast-catalog";
	import { sheetInset } from "../inspector/sheet-inset.svelte";

	const STATUS_ROOM = 56;
	const ABOVE_SHEET = 8;

	const offset = $derived({
		right: 16,
		bottom: sheetInset() ? sheetInset() + ABOVE_SHEET : STATUS_ROOM,
	});
</script>

<Toaster
	id={TOASTER}
	position="bottom-right"
	{offset}
	mobileOffset={offset}
	gap={8}
	closeButton
/>
