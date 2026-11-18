import type { Story, StoryState } from "../registry";
import type { ListRow } from "../../ui/inspector/CarouselItemRow.svelte";
import { countText, missingAlt } from "../../ui/content/carousel-list";
import type { UploadRow } from "../../ui/content/carousel-uploads";
import { cardView } from "../../media/card-view";
import type { UploadState } from "../../media/machine";

const THUMB = "/favicon-96x96.png";

const row = (
	index: number,
	name: string,
	alt: string,
	more: Partial<ListRow> = {},
): ListRow => ({
	index,
	pos: index * 10,
	kind: "image",
	name,
	src: name,
	alt,
	blank: false,
	thumbnail: index % 2 ? THUMB : null,
	duration: null,
	...more,
});

const THREE = [
	row(0, "IMG_4512.avif", "A cat asleep on a radiator in the winter sun"),
	row(1, "banner-hdr.avif", ""),
	row(2, "IMG_4513.avif", ""),
];
const ALL_ALT = THREE.map((item, index) => ({
	...item,
	alt: `Photo ${index + 1}`,
}));
const VIDEO = [
	...THREE.slice(0, 2),
	row(2, "clip.webm", "", { kind: "video", duration: "0:14", thumbnail: null }),
];
const LONG = [
	row(
		0,
		"IMG_4512 from the long weekend at the lake house, edited again.avif",
		"Lake at dawn",
	),
	row(1, "Screenshot 2026-11-08 at 14.22.31 with a very long name.avif", ""),
	row(2, "IMG_4513.avif", "A heron"),
];
const EIGHT = Array.from({ length: 8 }, (_, index) =>
	row(index, `IMG_45${10 + index}.avif`, index % 3 ? `Photo ${index + 1}` : ""),
);

const upload = (
	id: string,
	at: number,
	name: string,
	state: UploadState,
	elapsed = 0,
): UploadRow => ({
	id,
	at,
	name,
	preview: null,
	view: cardView({ name, state }, elapsed),
});
const CONVERTING = upload(
	"upload-1",
	3,
	"IMG_4514.heic",
	{
		phase: "converting",
		route: "still",
		done: 0,
		total: 1,
	},
	4_000,
);
const SENDING = upload("upload-2", 3, "IMG_4515.jpg", {
	phase: "uploading",
	loaded: 1_200_000,
	total: 3_400_000,
});
const QUEUED = upload("upload-3", 3, "IMG_4516.jpg", {
	phase: "queued",
	ahead: 1,
});
const FAILED = upload("upload-4", 1, "broken-export.heic", {
	phase: "failed",
	message: "The converter could not read this file",
	http: 422,
});

const noop = () => undefined;
const props = (rows: ListRow[], more: Record<string, unknown> = {}) => ({
	rows,
	count: countText(rows),
	missing: missingAlt(rows) > 0,
	onopen: noop,
	onmove: noop,
	onremove: noop,
	onadd: noop,
	onsplit: rows.length > 1 ? noop : null,
	onnextmissing: noop,
	onfiles: noop,
	onreorder: noop,
	class: "w-[592px] min-[1000px]:w-[256px]",
	...more,
});

const ITEM = (index: number) =>
	`[data-carousel-row="${index}"] [data-carousel-item]`;
const MENU = (index: number) =>
	`[data-carousel-row="${index}"] [data-carousel-menu]`;

const states: Record<string, StoryState> = {
	"three-items": { props: props(THREE), widths: [720, 1280] },
	"all-alt": { props: props(ALL_ALT) },
	"video-row": { props: props(VIDEO) },
	"row-hover": { props: props(THREE), actions: [{ hover: ITEM(1) }] },
	"row-focus": {
		props: props(THREE),
		actions: [{ focus: ITEM(0) }, { press: "ArrowDown" }],
	},
	"menu-focus": {
		props: props(THREE),
		ariaOnly: true,
		actions: [{ focus: ITEM(0) }, { press: "ArrowRight" }],
	},
	"row-menu-open": {
		props: props(THREE),
		actions: [{ click: MENU(1) }, { wait: "[role=menu]" }],
	},
	"first-row-menu-move-disabled": {
		props: props(THREE),
		ariaOnly: true,
		actions: [{ click: MENU(0) }, { wait: "[role=menu]" }],
	},
	"long-names": { props: props(LONG), widths: [720, 1280] },
	"scrolling-8-items": { props: props(EIGHT) },
	"one-item": { props: props(THREE.slice(0, 1)), ariaOnly: true },
	"dragging-row": { props: props(THREE, { drag: { from: 2, gap: 0 } }) },
	"dragging-autoscroll": {
		props: props(EIGHT, {
			drag: { from: 0, gap: 8 },
			class: "max-h-[300px] w-[592px] overflow-y-auto",
		}),
		actions: [{ scroll: ITEM(7) }],
	},
	"uploading-two": { props: props(THREE, { uploads: [CONVERTING, SENDING] }) },
	"queued-row": {
		props: props(THREE, { uploads: [CONVERTING, QUEUED] }),
		ariaOnly: true,
	},
	"row-error": { props: props(THREE, { uploads: [FAILED] }) },
};

export default {
	id: "carousel-items",
	kind: "view",
	group: "content",
	contract: "carousel",
	view: () => import("../../ui/inspector/CarouselItems.svelte"),
	states,
} satisfies Story;
