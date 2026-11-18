import type { Action, Story } from "../registry";

const BLANK = ".ProseMirror [data-component=Image].is-blank";
const UPLOAD =
	"[role=dialog][aria-label='Image settings'] button:has-text('Choose file')";
const CARD = "[data-upload-slot]";
const PHOTO = {
	name: "IMG_4512 from the long weekend.jpeg",
	from: "real-post/banner.avif",
};
const HEIC = { name: "IMG_4513.heic", from: "real-post/banner.avif" };
const PHASE_D =
	"current UI; the Phase D upload card (media lane M) puts Cancel and Retry on the 24 and 32 px scale and replaces title attributes with hint tooltips";

const upload = (file = PHOTO): Action[] => [
	{ click: BLANK },
	{ choose: { click: UPLOAD, files: [file] } },
	{ wait: CARD },
	{ press: "Escape" },
	{ scroll: CARD },
];

const converting = (route: string, done: number, total: number) => ({
	media: "step" as const,
	status: {
		phase: "converting",
		progress: { phase: "converting", route, done, total, step: "encode" },
	},
});

export default {
	id: "upload-card",
	kind: "scene",
	group: "content",
	fixture: "components",
	capture: [CARD],
	waive: {
		"hit-target": PHASE_D,
		"control-height": PHASE_D,
		"title-attribute": PHASE_D,
	},
	states: {
		"uploading-37": {
			actions: [
				{ media: "silence", ms: 600_000 },
				...upload(),
				{ media: "sent", loaded: 3_200_000, total: 8_100_000 },
			],
		},
		queued: {
			actions: [
				...upload(),
				{ media: "sent", loaded: 100, total: 100 },
				{ media: "step", status: { phase: "queued", ahead: 2 } },
			],
		},
		probing: {
			actions: [
				...upload(),
				{
					media: "step",
					status: { phase: "probing", progress: { phase: "probing" } },
				},
			],
		},
		"converting-still": { actions: [...upload(), converting("still", 0, 1)] },
		"converting-hdr": { actions: [...upload(), converting("hdr", 2, 3)] },
		finishing: {
			actions: [
				...upload(),
				{
					media: "step",
					status: { phase: "finishing", progress: { phase: "finishing" } },
				},
			],
		},
		"failed-heic": {
			actions: [
				...upload(HEIC),
				{
					media: "fail",
					response: {
						message: "macOS couldn't decode IMG_4513.heic",
						detail: "CGImageSourceCreateImageAtIndex returned nil",
					},
				},
			],
		},
		"failed-network": {
			actions: [
				...upload(),
				{
					media: "fail",
					response: { message: "Internal Server Error", http: 500 },
				},
			],
		},
		"long-name": {
			actions: [
				...upload({
					name: "IMG_4512 a very long file name from the long weekend in the mountains.jpeg",
					from: PHOTO.from,
				}),
			],
		},
	},
} satisfies Story;
