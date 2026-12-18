<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import * as Dialog from "../lib/components/ui/dialog/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import { Textarea } from "../lib/components/ui/textarea/index.js";
	import PanelHeader from "./PanelHeader.svelte";
	import { blockSource, setBlockSource } from "../chrome/source";

	type Props = {
		view: EditorView;
		version: number;
		pos: number;
		frameWidth: number;
		onclose: () => void;
	};
	const { view, version, pos, frameWidth, onclose }: Props = $props();

	const original = blockSource(view.state, pos);
	let value = $state(original);
	let saved = $state(original);
	let area = $state<HTMLTextAreaElement | null>(null);

	const width = $derived(Math.max(320, Math.min(640, frameWidth)));

	$effect(() => {
		void version;
		if (!view.state.doc.nodeAt(pos)) onclose();
	});

	const commit = () => {
		if (value === saved) return;
		saved = value;
		setBlockSource(pos, value)(view.state, view.dispatch);
	};

	const close = () => {
		commit();
		onclose();
		view.focus();
		requestAnimationFrame(() => view.focus());
	};

	const TABBABLE =
		"button:not([disabled]), textarea:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])";
	const trap = (event: KeyboardEvent) => {
		if (event.key !== "Tab") return;
		const root = event.currentTarget as HTMLElement;
		const items = Array.from(
			root.querySelectorAll<HTMLElement>(TABBABLE),
		).filter((item) => item.getClientRects().length > 0);
		const edge = event.shiftKey ? items[0] : items.at(-1);
		if (!edge || document.activeElement !== edge) return;
		event.preventDefault();
		(event.shiftKey ? items.at(-1) : items[0])?.focus();
	};

	const keydown = (event: KeyboardEvent) => {
		if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
		event.preventDefault();
		close();
	};
</script>

<Dialog.Root open onOpenChange={(next) => next || close()}>
	<Dialog.Content
		aria-label="Block source"
		showCloseButton={false}
		class="sm:max-w-none"
		style="width: {width}px"
		onOpenAutoFocus={(event) => {
			event.preventDefault();
			area?.focus();
		}}
		onCloseAutoFocus={(event) => event.preventDefault()}
		onkeydowncapture={trap}
	>
		<PanelHeader title="Source" closeLabel="Close source" onclose={close} />
		<Textarea
			bind:value
			bind:ref={area}
			aria-label="Block source"
			spellcheck={false}
			rows={6}
			class="max-h-[60vh] font-mono text-xs"
			onblur={commit}
			onkeydown={keydown}
		/>
		<Dialog.Footer class="items-center justify-between sm:justify-between">
			<span class="pl-1 text-xs text-muted-foreground">⌘↵ applies</span>
			<Button onclick={close}>Apply</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
