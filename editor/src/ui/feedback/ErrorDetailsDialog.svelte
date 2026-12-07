<script lang="ts">
	import CheckIcon from "@lucide/svelte/icons/check";
	import CopyIcon from "@lucide/svelte/icons/copy";
	import * as Dialog from "../../lib/components/ui/dialog/index.js";
	import { Button } from "../../lib/components/ui/button/index.js";
	import { Shortcut } from "../primitives";
	import { platform } from "../../commands/platform";
	import { clockTime, feedbackClock } from "../../feedback/clock.svelte";
	import {
		closeDetails,
		details,
		type OpenDetails,
	} from "../../feedback/details.svelte";

	type Props = { restore?: () => void };
	const { restore = () => undefined }: Props = $props();

	const COPIED_MS = 1500;
	const RING = "focus-visible:ring-2 focus-visible:ring-ring";
	const ON_PRIMARY =
		"[&_[data-slot=kbd]]:bg-primary-foreground/15 [&_[data-slot=kbd]]:text-primary-foreground [&_[data-slot=kbd]]:inset-ring-0";
	let copied = $state(false);
	let timer: unknown;
	let shown = $state<OpenDetails | null>(null);

	$effect(() => {
		if (details.current) shown = details.current;
	});

	const copy = async () => {
		if (!shown) return;
		const written = await navigator.clipboard
			?.writeText(shown.log)
			.then(() => true)
			.catch(() => false);
		if (!written) return;
		const clock = feedbackClock();
		clock.clearTimeout(timer);
		copied = true;
		timer = clock.setTimeout(() => (copied = false), COPIED_MS);
	};

	const primary = (event: KeyboardEvent) => {
		const mod = platform === "mac" ? event.metaKey : event.ctrlKey;
		if (event.code !== "Enter" || !mod || event.altKey || event.shiftKey)
			return;
		event.preventDefault();
		void copy();
	};

	const returnFocus = (event: Event) => {
		event.preventDefault();
		const opener = shown?.opener;
		copied = false;
		if (opener?.isConnected) opener.focus();
		else restore();
	};
</script>

<Dialog.Root
	open={details.current !== null}
	onOpenChange={(open) => !open && closeDetails()}
>
	<Dialog.Content
		class="gap-3 p-4 sm:max-w-[480px]"
		showCloseButton={false}
		onkeydowncapture={primary}
		onCloseAutoFocus={returnFocus}
		data-postkit-error-details
	>
		<Dialog.Header class="gap-1">
			<Dialog.Title class="[overflow-wrap:anywhere]">
				{shown?.title}
			</Dialog.Title>
			<Dialog.Description>
				{shown ? clockTime(shown.at) : ""}
			</Dialog.Description>
		</Dialog.Header>
		<div
			class="max-h-60 overflow-y-auto rounded-lg bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
			tabindex="0"
			role="textbox"
			aria-readonly="true"
			aria-multiline="true"
			aria-label="Log"
		>
			<pre
				class="p-3 font-mono text-xs leading-4 [overflow-wrap:anywhere] whitespace-pre-wrap">{shown?.log}</pre>
		</div>
		<Dialog.Footer>
			<Button variant="outline" class={RING} onclick={closeDetails}>
				Close
			</Button>
			<Button class={RING} onclick={copy} data-details-copy>
				{#if copied}
					<CheckIcon />Copied
				{:else}
					<CopyIcon />Copy log<Shortcut keys="Mod-Enter" class={ON_PRIMARY} />
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
