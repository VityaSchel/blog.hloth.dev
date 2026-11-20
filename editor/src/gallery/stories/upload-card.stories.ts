import type { Action, Story } from "../registry";

const PICK =
	".ProseMirror [data-component=Image].is-blank button:has-text('Choose images')";
const CARD = "[data-upload-slot]";
const BATCH = "[data-upload-batch]";
const CANCEL = "[data-upload-slot] button:has-text('Cancel')";
const PHOTO = {
	name: "IMG_4512 from the long weekend.jpeg",
	from: "real-post/f0a77f269fae089b.avif",
};
const HEIC = { name: "IMG_4513.heic", from: "real-post/banner.avif" };
const LONG_HEIC = {
	name: "IMG_4513 a very long file name from the long weekend in the mountains.heic",
	from: HEIC.from,
};

const BATCH_FILES = ["IMG_4513.heic", "IMG_4514.heic", "IMG_4515.heic"].map(
	(name) => ({ name, from: HEIC.from }),
);

const CLOSING = '.ProseMirror > p:text-is("The closing paragraph.")';
const PALETTE = "[data-postkit-palette=insert]";

const blockMode = (block: string): Action[] => [
	{ click: block, at: { x: 40, y: 8 } },
	{ press: "Escape" },
];

const fromPalette = (row: string, files: (typeof PHOTO)[]): Action[] => [
	...blockMode(CLOSING),
	{ command: "block.insertBelow" },
	{ wait: PALETTE },
	{ choose: { click: `${PALETTE} [data-value=${row}]`, files } },
	{ wait: CARD },
];

const upload = (file = HEIC): Action[] => [
	{ choose: { click: PICK, files: [file] } },
	{ wait: CARD },
	{ scroll: CARD },
];

const converting = (route: string, done: number, total: number) => ({
	media: "step" as const,
	status: {
		phase: "converting",
		progress: { phase: "converting", route, done, total, step: "encode" },
	},
});

const stalled = (file: typeof PHOTO): Action[] => [
	...upload(file),
	converting("still", 0, 1),
	{ media: "silence", ms: 600_000 },
	{ tick: 21_000 },
	{ wait: "[data-upload-phase=stalled]" },
];

const canceling: Action[] = [
	...upload(),
	converting("still", 0, 1),
	{ click: CANCEL },
	{ wait: "[data-upload-phase=canceling]" },
];

export default {
	id: "upload-card",
	kind: "scene",
	group: "content",
	fixture: "components",
	capture: [`${BATCH}, ${CARD}`],
	masks: ["[data-postkit-handle]"],
	contract: "upload-progress",
	states: {
		row: { actions: [...upload(), converting("still", 0, 1)] },
		queued: {
			ariaOnly: true,
			actions: [
				...upload(),
				{ media: "sent", loaded: 100, total: 100 },
				{ media: "step", status: { phase: "queued", ahead: 2 } },
			],
		},
		"uploading-bytes": {
			actions: [
				{ media: "silence", ms: 600_000 },
				...upload(),
				{ media: "sent", loaded: 3_355_443, total: 8_493_466 },
			],
		},
		reading: {
			ariaOnly: true,
			actions: [
				...upload(),
				{
					media: "step",
					status: { phase: "probing", progress: { phase: "probing" } },
				},
			],
		},
		"sized-preview": {
			actions: [...upload(PHOTO), converting("still", 0, 1)],
		},
		"converting-hdr": {
			actions: [...upload(), converting("hdr", 1, 3), { tick: 7000 }],
		},
		"converting-video": {
			ariaOnly: true,
			actions: [...upload(), converting("video", 1, 2), { tick: 34_000 }],
		},
		saving: {
			actions: [
				...upload(),
				{
					media: "step",
					status: { phase: "finishing", progress: { phase: "finishing" } },
				},
			],
		},
		stalled: { actions: stalled(HEIC) },
		"stalled-sized": { actions: stalled(PHOTO) },
		canceling: { actions: canceling },
		"cancel-slow": {
			actions: [
				...canceling,
				{ tick: 10_000 },
				{ wait: "[data-upload-alert]" },
			],
		},
		"failed-heic": {
			actions: [
				...upload(),
				{
					media: "fail",
					response: {
						message: "macOS couldn't decode IMG_4513.heic",
						detail: "CGImageSourceCreateImageAtIndex returned nil",
						retry: false,
					},
				},
				{ wait: "[data-upload-alert]" },
			],
		},
		"failed-network": {
			actions: [
				...upload(),
				{
					media: "fail",
					response: { message: "Internal Server Error", http: 500 },
				},
				{ wait: "[data-upload-alert]" },
			],
		},
		"anchor-moved": {
			actions: [
				...fromPalette("image", [HEIC]),
				converting("still", 0, 1),
				...blockMode(CLOSING),
				{ press: "Backspace" },
				{ gone: CLOSING },
				{ scroll: CARD },
			],
		},
		"in-strip-last": {
			widths: [720, 1280],
			actions: [
				...fromPalette("carousel", [HEIC]),
				converting("still", 0, 1),
				{ click: ".ProseMirror > p:first-of-type", at: { x: 40, y: 8 } },
				{ gone: "[data-postkit-inspector]" },
				{ scroll: CARD },
			],
		},
		"batch-label": {
			actions: [
				{ choose: { click: PICK, files: BATCH_FILES } },
				{ wait: BATCH },
				{ scroll: BATCH },
			],
		},
		"long-name": {
			actions: [...upload(LONG_HEIC), converting("still", 0, 1)],
		},
	},
} satisfies Story;
