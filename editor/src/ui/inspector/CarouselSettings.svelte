<script lang="ts">
	import { NodeSelection } from "prosemirror-state";
	import type { SettingsViewProps } from "./settings-views";
	import {
		albumAt,
		albumEnd,
		itemPositions,
		splitCarousel,
	} from "../../media/carousel";
	import { addToCarousel } from "../../media/carousel-chrome";
	import { queueUploads } from "../../media/queue";
	import {
		naturalOrder,
		uploadedName,
		uploadedThumbnail,
	} from "../../media/client";
	import { formatDuration } from "../../media/media-meta";
	import { renderedMedia } from "../../media/rendered-media";
	import { sayUpload } from "../../media/live-regions";
	import {
		countText,
		itemRows,
		missingAlt,
		moveAt,
		nextMissing,
		removeAt,
		selectItem,
	} from "../content/carousel-list";
	import { requestFocus } from "../content/carousel-focus";
	import {
		albumSlot,
		runUploadAction,
		slotPlaces,
		uploadRows,
		type SlotPlace,
	} from "../content/carousel-uploads";
	import { isSettled } from "../../media/machine";
	import { uploadOf } from "../../media/uploads.svelte";
	import AlbumDisplay from "./AlbumDisplay.svelte";
	import LayoutField from "./LayoutField.svelte";
	import CarouselItems from "./CarouselItems.svelte";
	import PropFields from "./PropFields.svelte";
	import type { ListRow } from "./CarouselItemRow.svelte";

	const { view, version, target, slug }: SettingsViewProps = $props();

	let loads = $state(0);
	let places = $state<SlotPlace[]>([]);
	let now = $state(Date.now());
	$effect(() => {
		void version;
		const root = view.nodeDOM(target.pos);
		if (!(root instanceof HTMLElement)) return;
		const loaded = () => (loads += 1);
		const slots = () => (places = slotPlaces(root));
		slots();
		const observer = new MutationObserver(loaded);
		observer.observe(root, {
			subtree: true,
			attributeFilter: ["src", "srcset"],
		});
		const children = new MutationObserver(slots);
		children.observe(albumSlot(root), { childList: true });
		root.addEventListener("load", loaded, true);
		root.addEventListener("loadedmetadata", loaded, true);
		return () => {
			observer.disconnect();
			children.disconnect();
			root.removeEventListener("load", loaded, true);
			root.removeEventListener("loadedmetadata", loaded, true);
		};
	});

	const carousel = $derived(
		(void version, void loads, albumAt(view.state.doc, target.pos)),
	);
	const dom = (pos: number) => {
		const element = view.nodeDOM(pos);
		return element instanceof HTMLElement ? element : null;
	};
	const rows = $derived<ListRow[]>(
		carousel
			? itemRows(
					carousel,
					(pos, src) =>
						(src ? uploadedName(src) : null) ?? renderedMedia(dom(pos)).file,
				).map((row) => {
					const media = renderedMedia(dom(row.pos));
					return {
						...row,
						thumbnail:
							media.thumbnail ?? (row.src ? uploadedThumbnail(row.src) : null),
						duration:
							row.kind === "video" && media.duration
								? formatDuration(media.duration)
								: null,
					};
				})
			: [],
	);

	const working = $derived(
		places.some(({ id }) => {
			const state = uploadOf(id)?.state;
			return state !== undefined && !isSettled(state);
		}),
	);
	$effect(() => {
		if (!working) return;
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});
	const uploads = $derived(uploadRows(places, now));

	const keepCarousel = (tr: ReturnType<typeof moveAt>) => {
		if (!tr || !carousel) return;
		view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, carousel.pos)));
	};

	const open = (index: number) => {
		requestFocus({ kind: "field", id: "postkit-field-alt" });
		const tr = carousel && selectItem(view.state, carousel, index);
		if (tr) view.dispatch(tr.scrollIntoView());
	};
	const move = (index: number, delta: number) => {
		if (!carousel) return;
		keepCarousel(moveAt(view.state, carousel, index, delta));
		sayUpload(
			`Moved to position ${index + delta + 1} of ${rows.length}`,
			"polite",
		);
	};
	const reorder = (from: number, to: number) => move(from, to - from);
	const remove = (index: number) => {
		if (!carousel) return;
		const name = rows[index]?.name ?? "item";
		const last = carousel.node.childCount === 1;
		const tr = removeAt(view.state, carousel, index);
		view.dispatch(
			last ? tr : tr.setSelection(NodeSelection.create(tr.doc, carousel.pos)),
		);
		sayUpload(`Removed ${name}`, "polite");
		if (last) view.focus();
	};
	const add = () => void addToCarousel(view, slug, target.pos + 1);
	const files = (picked: File[], gap: number) => {
		if (!carousel) return;
		const at = itemPositions(carousel)[gap] ?? albumEnd(carousel);
		queueUploads(view, slug, naturalOrder(picked), at);
	};
	const split = () => {
		if (!carousel) return;
		view.dispatch(splitCarousel(view.state, carousel).scrollIntoView());
		view.focus();
	};
	const nextMissingAlt = () => {
		const index = nextMissing(rows);
		if (index === null) return;
		open(index);
	};
</script>

<AlbumDisplay {view} {version} pos={target.pos} />
<LayoutField {view} {version} {target} />
<CarouselItems
	{rows}
	label="{target.spec.label} items"
	count={countText(rows)}
	missing={missingAlt(rows) > 0}
	onopen={open}
	onmove={move}
	onremove={remove}
	onadd={add}
	onsplit={rows.length > 1 ? split : null}
	onnextmissing={nextMissingAlt}
	onfiles={files}
	onreorder={reorder}
	{uploads}
	onupload={(row, action) => void runUploadAction(dom(target.pos), row, action)}
/>
<PropFields {view} {version} {target} {slug} />
