<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import * as ToggleGroup from "../../lib/components/ui/toggle-group/index.js";
	import { Input } from "../../lib/components/ui/input/index.js";
	import type { ComponentAnchor } from "../../chrome/anchors";
	import { commitAttributes, targetAttributes } from "../../chrome/mark-anchor";
	import {
		defaultTilt,
		isImageSide,
		sideOf,
		SIDE_TILT_RANGE,
		tidyTilt,
		tiltOf,
		withSide,
		withTilt,
	} from "../../chrome/image-side";

	type Props = { view: EditorView; version: number; target: ComponentAnchor };
	const { view, version, target }: Props = $props();

	const ID = "postkit-field-position";
	const TILT = "postkit-field-rotate";
	const CHOICES = [
		{ key: "text", label: "In the text" },
		{ key: "left", label: "Left side" },
		{ key: "right", label: "Right side" },
	];

	const attributes = $derived((void version, targetAttributes(view, target)));
	const side = $derived(sideOf(attributes));
	const tilt = $derived(tiltOf(attributes));

	const pick = (key: string) => {
		const next = isImageSide(key) ? key : key === "text" ? null : side;
		if (next === side) return;
		const current = targetAttributes(view, target);
		commitAttributes(view, target, withSide(current, next));
	};

	const setTilt = (input: HTMLInputElement) => {
		const value = tidyTilt(input.value);
		input.value = value === null ? "" : String(value);
		const current = targetAttributes(view, target);
		const next = withTilt(current, value);
		if (JSON.stringify(next) !== JSON.stringify(current))
			commitAttributes(view, target, next);
	};
</script>

<div class="flex flex-col gap-1.5" data-image-position>
	<span class="postkit-field-label" id="{ID}-label">Position</span>
	<ToggleGroup.Root
		id={ID}
		type="single"
		variant="outline"
		class="w-full"
		aria-labelledby="{ID}-label"
		aria-describedby="{ID}-note"
		bind:value={() => side ?? "text", pick}
	>
		{#each CHOICES as { key, label } (key)}
			<ToggleGroup.Item
				id="{ID}-{key}"
				value={key}
				class="min-w-0 flex-1 px-1.5"
				onmousedown={(event) => event.preventDefault()}
			>
				{label}
			</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
	<span id="{ID}-note" class="text-chrome-xs text-muted-foreground">
		Side images float beside the text, in the margin on wide screens.
	</span>
</div>
{#if side}
	<div class="postkit-field">
		<label class="postkit-field-label" for={TILT}>Rotation</label>
		<Input
			id={TILT}
			type="number"
			min={SIDE_TILT_RANGE.min}
			max={SIDE_TILT_RANGE.max}
			step={SIDE_TILT_RANGE.step}
			placeholder={String(defaultTilt(side))}
			aria-describedby="{TILT}-note"
			value={tilt === null ? "" : String(tilt)}
			onchange={(event) => setTilt(event.currentTarget)}
		/>
		<span id="{TILT}-note" class="text-chrome-xs text-muted-foreground">
			Tilt in degrees, -45 to 45. 0 keeps it straight.
		</span>
	</div>
{/if}
