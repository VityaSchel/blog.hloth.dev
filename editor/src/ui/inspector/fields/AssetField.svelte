<script lang="ts">
	import AssetItem from "./AssetItem.svelte";
	import PosterFrame from "./PosterFrame.svelte";
	import { forgetFramePoster, frameWork } from "../../../media/frame-view";
	import {
		dragKindOf,
		failureOf,
		type AssetDrag,
	} from "../../../media/asset-view";
	import { ACCEPT, headroomLabel, pickFiles } from "../../../media/client";
	import {
		requestAssetUpload,
		selectedAssetElement,
	} from "../../../media/replace";
	import {
		cancelUpload,
		forgetUpload,
		retryUpload,
		startUpload,
		uploadOf,
	} from "../../../media/uploads.svelte";
	import { isSettled, percentOf, statusText } from "../../../media/machine";
	import {
		factLine,
		routeNote,
		sessionFacts,
		storedSize,
	} from "../../../media/media-meta";
	import { renderedMedia, watchMedia } from "../../../media/rendered-media";
	import {
		fieldKey,
		fieldUpload,
		propNameOf,
		trackFieldUpload,
	} from "../../../media/field-uploads";

	type Props = {
		id: string;
		slug: string;
		accept: "image" | "video";
		identifier: string | undefined;
		headroom?: number | null;
		labelId?: string;
		video?: string;
		onreplace: (identifiers: string[]) => void;
	};
	const {
		id,
		slug,
		accept,
		identifier,
		headroom = null,
		labelId = `${id}-label`,
		video,
		onreplace,
	}: Props = $props();

	const key = $derived(fieldKey(propNameOf(id), identifier));
	let tracked = $derived(fieldUpload(key));
	let started = $state(0);
	let now = $state(Date.now());
	let stored = $state<number | undefined>();
	let dragover = $state<AssetDrag>(null);

	const upload = $derived(tracked ? uploadOf(tracked) : undefined);
	const busy = $derived(upload && !isSettled(upload.state));
	const job = $derived(frameWork(key, now));
	let renders = $state(0);
	$effect(() => {
		void identifier;
		return watchMedia(selectedAssetElement(), () => renders++);
	});
	const rendered = $derived(
		(void identifier,
		void renders,
		renderedMedia(selectedAssetElement(), accept, propNameOf(id))),
	);
	const session = $derived(sessionFacts(identifier));

	$effect(() => {
		const url = rendered.url;
		stored = undefined;
		void storedSize(url).then((size) => {
			if (rendered.url === url) stored = size;
		});
	});

	$effect(() => {
		if (!busy && !job?.busy) return;
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	const stage = $derived(
		upload && busy
			? {
					label: statusText(upload.state),
					percent: percentOf(upload.state),
					elapsedMs: Math.max(0, now - started),
				}
			: (job?.stage ?? null),
	);
	const failure = $derived(
		(upload && failureOf(upload.state, upload.name)) || (job?.failure ?? null),
	);
	const name = $derived(
		busy
			? upload!.name
			: job?.busy
				? job.name
				: (session.name ?? rendered.file ?? null),
	);
	const facts = $derived({
		...rendered,
		storedBytes: stored,
		sourceBytes: session.sourceBytes,
	});
	const meta = $derived(factLine(facts));
	const note = $derived(routeNote(facts));

	const begin = (files: File[]) => {
		if (!files.length) return;
		forgetFramePoster(key);
		const next =
			requestAssetUpload({ files, propName: propNameOf(id) }) ??
			startUpload(slug, files[0], (result) => onreplace(result.identifiers)).id;
		trackFieldUpload(key, next);
		tracked = next;
		started = now = Date.now();
	};
	const choose = async () =>
		begin(
			await pickFiles({ accept: ACCEPT[accept], multiple: accept === "image" }),
		);
	const dismiss = () => {
		if (tracked) forgetUpload(tracked);
		tracked = undefined;
		forgetFramePoster(key);
	};

	const over = (event: DragEvent) => {
		dragover = dragKindOf(event, accept);
		if (!dragover) return;
		event.preventDefault();
		if (event.dataTransfer)
			event.dataTransfer.dropEffect = dragover === "valid" ? "copy" : "none";
	};
	const drop = (event: DragEvent) => {
		const kind = dragKindOf(event, accept);
		dragover = null;
		if (!kind) return;
		event.preventDefault();
		if (kind === "valid") begin(Array.from(event.dataTransfer?.files ?? []));
	};
</script>

<div
	class="flex w-full min-w-0 flex-col gap-1.5"
	role="presentation"
	ondragover={over}
	ondragleave={() => (dragover = null)}
	ondrop={drop}
	data-asset-upload={upload?.state.phase}
	data-upload-field={tracked}
>
	<AssetItem
		{labelId}
		{accept}
		{name}
		{meta}
		{note}
		thumbnail={busy
			? (upload!.preview ?? null)
			: job?.busy
				? job.preview
				: (rendered.thumbnail ?? session.thumbnail)}
		hdr={headroom !== null ? headroomLabel(headroom) : null}
		{stage}
		{failure}
		{dragover}
		onchoose={choose}
		oncancel={tracked && busy
			? () => cancelUpload(tracked!)
			: job?.busy
				? job.cancel
				: undefined}
		onretry={tracked ? () => retryUpload(tracked!) : job?.retry}
		ondismiss={dismiss}
	/>
	{#if video && accept === "image"}
		<PosterFrame
			{slug}
			{video}
			poster={identifier}
			fieldKey={key}
			onstart={dismiss}
		/>
	{/if}
</div>
