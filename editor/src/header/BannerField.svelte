<script lang="ts">
	import ImageIcon from "@lucide/svelte/icons/image";
	import UploadIcon from "@lucide/svelte/icons/upload";
	import * as Popover from "../lib/components/ui/popover/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import { Input } from "../lib/components/ui/input/index.js";
	import type { RenderQueue } from "../render/queue";
	import { ACCEPT, pickFile, rememberUpload } from "../media/client";
	import { forgetUpload, startUpload, uploadOf } from "../media/uploads.svelte";
	import { isSettled } from "../media/machine";
	import UploadRow from "../ui/UploadRow.svelte";
	import { cn } from "../lib/utils";
	import PanelHeader from "../ui/PanelHeader.svelte";
	import { BANNER_SHAPE, BANNER_VIEW_BOX } from "./banner-shape";

	type Props = {
		slug: string;
		queue: RenderQueue;
		file: string | undefined;
		alt: string | undefined;
		initialHtml: string;
		onchange: (next: { banner?: string; bannerAlt?: string }) => void;
	};
	const { slug, queue, file, alt, initialHtml, onchange }: Props = $props();

	let open = $state(false);
	let over = $state(false);
	let error = $state<string | null>(null);
	let html = $state(initialHtml);
	let rendered = `${file ?? ""} ${alt ?? ""}`;

	$effect(() => {
		const key = `${file ?? ""} ${alt ?? ""}`;
		if (key === rendered || !file) return;
		rendered = key;
		void queue
			.render({
				name: "PostBanner",
				attributes: [
					{ kind: "string", name: "file", value: file },
					{ kind: "string", name: "alt", value: alt ?? "" },
				],
			})
			.then((outcome) => {
				if (key !== rendered) return;
				if (outcome.status === "ok") {
					html = outcome.html;
					error = null;
				} else
					error = outcome.status === "error" ? outcome.message : outcome.status;
			});
	});

	let tracked = $state<string | null>(null);
	const current = $derived(tracked ? uploadOf(tracked) : undefined);
	const busy = $derived(current !== undefined && !isSettled(current.state));

	const upload = (picked: File | null) => {
		if (!picked || busy) return;
		if (tracked) forgetUpload(tracked);
		error = null;
		tracked = startUpload(slug, picked, (result) => {
			rememberUpload(result, picked);
			onchange({ banner: `./${result.files[0]}` });
		}).id;
	};
</script>

<div class="postkit-banner-field" class:is-empty={!file}>
	<Popover.Root bind:open>
		<Popover.Trigger
			aria-label="Banner settings"
			class="postkit-banner-surface"
		>
			{#if file}
				<!-- eslint-disable-next-line svelte/no-at-html-tags -->
				{@html html}
			{:else}
				<span class="postkit-banner-empty"
					><ImageIcon size={20} /> Add a banner</span
				>
			{/if}
			<svg
				class="postkit-banner-outline"
				viewBox={BANNER_VIEW_BOX}
				preserveAspectRatio="none"
				aria-hidden="true"
			>
				<path class="is-narrow" d={BANNER_SHAPE.narrow} />
				<path class="is-wide" d={BANNER_SHAPE.wide} />
			</svg>
		</Popover.Trigger>
		<Popover.Content
			align="start"
			sideOffset={8}
			collisionPadding={8}
			role="dialog"
			aria-label="Banner settings"
			class={cn("w-80", over && "ring-2 ring-ring")}
			onOpenAutoFocus={(event) => event.preventDefault()}
			ondragover={(event: DragEvent) => {
				event.preventDefault();
				over = true;
			}}
			ondragleave={() => (over = false)}
			ondrop={(event: DragEvent) => {
				event.preventDefault();
				over = false;
				upload(event.dataTransfer?.files[0] ?? null);
			}}
		>
			<PanelHeader
				title="Banner"
				closeLabel="Close banner settings"
				onclose={() => (open = false)}
			/>
			<label class="postkit-field">
				<span class="postkit-field-label">Alt text</span>
				<Input
					value={alt ?? ""}
					aria-label="Banner alt text"
					onchange={(event) =>
						onchange({ bannerAlt: event.currentTarget.value })}
				/>
			</label>
			{#if error}<span class="px-1 text-xs text-destructive">{error}</span>{/if}
			{#if current && current.state.phase !== "done"}<UploadRow
					upload={current}
				/>{/if}
			<span class="postkit-banner-hint">Drop an image on this panel, or</span>
			<Button
				type="button"
				class="w-full"
				disabled={busy}
				onclick={async () => upload(await pickFile(ACCEPT.image))}
			>
				<UploadIcon />
				<span>{file ? "Replace image" : "Upload image"}</span>
			</Button>
		</Popover.Content>
	</Popover.Root>
</div>
