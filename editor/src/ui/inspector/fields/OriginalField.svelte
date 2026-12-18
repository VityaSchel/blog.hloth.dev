<script lang="ts">
	import type { JsxAttribute } from "../../../mdx-doc/attributes";
	import type { FieldChange } from "../../field-consequences";
	import { pickFile } from "../../../media/client";
	import {
		ACCEPT_ORIGINAL,
		fetchOriginal,
		originalDescription,
		shipOriginal,
		type OriginalInfo,
	} from "../../../media/original-client";
	import { Button } from "../../../lib/components/ui/button/index.js";
	import SwitchField from "./SwitchField.svelte";
	import FieldNote from "./FieldNote.svelte";

	type Props = {
		id: string;
		label: string;
		slug: string;
		source: JsxAttribute | undefined;
		attribute: JsxAttribute | undefined;
		onchange: (changes: FieldChange[]) => void;
	};
	const { id, label, slug, source, attribute, onchange }: Props = $props();

	const src = $derived(source?.kind === "expression" ? source.value : null);
	const shipped = $derived(
		attribute?.kind === "expression" ? attribute.value : null,
	);
	let info = $state<OriginalInfo | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let asked = 0;

	$effect(() => {
		const request = ++asked;
		const wanted = src;
		const linked = shipped;
		if (!wanted) return;
		void fetchOriginal(slug, wanted, linked).then((next) => {
			if (request === asked) info = next;
		});
	});

	const on = $derived(shipped !== null);
	const missing = $derived(!on && info !== null && info.stored === null);
	const description = $derived(originalDescription({ on, busy, info }));

	const ship = async (file?: File) => {
		if (!src || busy) return;
		busy = true;
		error = null;
		const result = await shipOriginal(slug, src, file);
		busy = false;
		if (result.status === "ok")
			onchange([
				["original", { kind: "expression", value: result.identifier }],
			]);
		else error = result.message;
	};

	const toggle = (next: boolean) => {
		if (busy) return;
		error = null;
		if (next) void ship();
		else onchange([["original", null]]);
	};

	const choose = async () => {
		const file = await pickFile(ACCEPT_ORIGINAL);
		if (file) await ship(file);
	};
</script>

{#if src}
	<div class="flex flex-col gap-1" data-original-field>
		<SwitchField
			{id}
			{label}
			checked={on || busy}
			disabled={missing && !busy}
			{description}
			onchange={toggle}
		/>
		{#if missing && !busy}
			<div class="px-2">
				<Button variant="outline" size="xs" tabindex={0} onclick={choose}>
					Choose file…
				</Button>
			</div>
		{/if}
		{#if error}
			<div class="px-2" role="alert">
				<FieldNote id="{id}-error" {error} />
			</div>
		{/if}
	</div>
{/if}
