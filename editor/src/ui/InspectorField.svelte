<script lang="ts">
	import type { PropSpec } from "blog.hloth.dev-shared/src/component-specs";
	import { emojiManifest } from "blog.hloth.dev-shared/src/emoji-manifest.generated";
	import type { AttributeInput, JsxAttribute } from "../mdx-doc/attributes";
	import type { FieldChange } from "./field-consequences";
	import SmileIcon from "@lucide/svelte/icons/smile";
	import * as Popover from "../lib/components/ui/popover/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import { Input } from "../lib/components/ui/input/index.js";
	import EmojiGrid from "./EmojiGrid.svelte";
	import AssetField from "./inspector/fields/AssetField.svelte";
	import { numericText } from "./inspector/fields/field-copy";

	type Props = {
		prop: PropSpec;
		attribute: JsxAttribute | undefined;
		slug: string;
		headroom?: number | null;
		onchange: (changes: FieldChange[]) => void;
	};
	const { prop, attribute, slug, headroom = null, onchange }: Props = $props();

	let emojiOpen = $state(false);
	const text = $derived(
		attribute && "value" in attribute ? attribute.value : "",
	);
	const emojiFile = $derived(
		emojiManifest.find((entry) => entry.code === text)?.file,
	);
	const id = `postkit-field-${prop.name}`;
	const labelId = `${id}-label`;
	const set = (input: AttributeInput) => onchange([[prop.name, input]]);

	const replaceAsset = (identifiers: string[]) => {
		if (prop.kind !== "asset") return;
		const chosen = identifiers[prop.variant ?? 0] ?? identifiers[0];
		const changes: FieldChange[] = [
			[prop.name, { kind: "expression", value: chosen }],
		];
		if (prop.companion && identifiers[1])
			changes.push([
				prop.companion,
				{ kind: "expression", value: identifiers[1] },
			]);
		onchange(changes);
	};

	const setNumber = (input: HTMLInputElement) => {
		if (prop.kind !== "number") return;
		const parsed = Number.parseFloat(input.value);
		if (!input.value.trim() || Number.isNaN(parsed)) {
			input.value = "";
			set(null);
			return;
		}
		const clamped = Math.min(prop.max, Math.max(prop.min, parsed));
		const stepped = Math.round(clamped / prop.step) * prop.step;
		const tidy = String(Number(stepped.toFixed(6)));
		input.value = tidy;
		set({ kind: "expression", value: tidy });
	};
</script>

{#if prop.kind === "asset"}
	<div class="postkit-field" role="group" aria-labelledby={labelId}>
		<span class="postkit-field-label" id={labelId}>{prop.label}</span>
		<AssetField
			{id}
			{slug}
			accept={prop.accept}
			{headroom}
			identifier={attribute?.kind === "expression"
				? attribute.value
				: undefined}
			onreplace={replaceAsset}
		/>
	</div>
{:else if prop.kind === "emoji"}
	<div class="postkit-field" role="group" aria-labelledby={labelId}>
		<span class="postkit-field-label" id={labelId}>{prop.label}</span>
		<Popover.Root bind:open={emojiOpen}>
			<Popover.Trigger
				{id}
				aria-label={prop.label}
				data-popover-trigger
				onmousedown={(event: MouseEvent) => event.preventDefault()}
			>
				{#snippet child({ props })}
					<Button
						{...props}
						variant="outline"
						size="default"
						class="w-full justify-start rounded-md bg-transparent hover:bg-accent aria-expanded:bg-accent"
					>
						{#if emojiFile}<img
								src="/src/assets/emoji/{emojiFile}"
								alt=""
								width="20"
								height="20"
							/>{:else}<SmileIcon />{/if}
						<span>{text || "Choose"}</span>
					</Button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content
				align="start"
				sideOffset={6}
				role="dialog"
				aria-label="Choose emoji"
				class="w-auto"
				onOpenAutoFocus={(event) => event.preventDefault()}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					document.getElementById(id)?.focus({ preventScroll: true });
				}}
			>
				<EmojiGrid
					current={text}
					onpick={(code) => {
						emojiOpen = false;
						set({ kind: "string", value: code });
					}}
				/>
			</Popover.Content>
		</Popover.Root>
	</div>
{:else if prop.kind === "number"}
	<label class="postkit-field" for={id}>
		<span class="postkit-field-label">{prop.label}</span>
		<Input
			{id}
			type="number"
			min={prop.min}
			max={prop.max}
			step={prop.step}
			placeholder={String(Number(prop.fallback.toFixed(2)))}
			value={numericText(text)}
			onchange={(event) => setNumber(event.currentTarget)}
		/>
	</label>
{/if}
