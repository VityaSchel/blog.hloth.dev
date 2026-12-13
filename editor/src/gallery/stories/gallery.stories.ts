import type { Action, Story } from "../registry";

const GRID = ".ProseMirror > [data-component=Gallery]";
const SLOT = `${GRID} > [data-postkit-slot]`;
const ITEM = `${SLOT} > [data-component]:nth-child(2)`;
const PLACED = `${SLOT} > [data-postkit-cell="2"]`;
const BELOW = '.ProseMirror > p:text-is("The closing paragraph.")';
const PEEK = "[data-postkit-peek]";
const OPEN = "[data-postkit-inspector]";
const SHOWN = `${PEEK}, ${OPEN}`;
const ROW = (index: number) =>
	`${OPEN} [data-carousel-row="${index}"] [data-carousel-item]`;
const ADD = `${OPEN} button:has-text("Add images or videos")`;
const DISPLAY = "#postkit-field-display-as";
const LAYOUT = "#postkit-field-layout";
const flatten = [`${GRID} img`];
const MASKS = [
	`${OPEN} [data-slot=item-media]`,
	`${OPEN} [aria-hidden=true][style*=background-image]`,
	`${OPEN} [data-original-field]`,
];
const BESIDE = "body:not(:has([data-postkit-inspector=sheet]))";
const SPACERS = `${BESIDE} .ProseMirror > p:text-matches("^Spacer")`;
const FILE = { name: "IMG_4514.avif", from: "real-post/f0a77f269fae089b.avif" };

const atRest: Action[] = [
	{ scroll: GRID },
	{ wait: PLACED },
	{ decoded: `${GRID} img` },
	{ scroll: GRID },
];
const gallery: Action[] = [
	...atRest,
	{ click: GRID, at: { x: 40, y: 5 } },
	{ wait: `${GRID}.is-selected` },
	{ wait: SHOWN },
];
const item: Action[] = [
	...atRest,
	{ click: ITEM },
	{ wait: `${ITEM}.is-selected` },
	{ wait: SHOWN },
];
const sheet: Action[] = [...gallery, { press: "Enter" }, { wait: ROW(0) }];

export default {
	id: "gallery",
	kind: "scene",
	group: "content",
	fixture: "album",
	capture: [GRID, SHOWN],
	masks: MASKS,
	states: {
		default: {
			widths: [720, 1280],
			actions: [...atRest, { scroll: BELOW }, { scroll: GRID }],
			masks: [],
			flatten,
		},
		"gallery-selected": { widths: [720, 1280], actions: gallery, flatten },
		"item-selected": { widths: [720, 1280], actions: item, flatten },
		"item-next": {
			ariaOnly: true,
			actions: [
				...item,
				{ press: "ArrowRight" },
				{ wait: `${SLOT} > [data-component]:nth-child(3).is-selected` },
			],
		},
		"settings-list": { widths: [720, 1280], actions: sheet, flatten },
		"item-view": {
			widths: [720, 1280],
			actions: [
				...sheet,
				{ click: ROW(1) },
				{ wait: `${OPEN} #postkit-field-alt` },
			],
			masks: [...MASKS, SPACERS],
			flatten,
		},
		"layout-featured": {
			actions: [
				...sheet,
				{ click: `${LAYOUT}-featured` },
				{ wait: `${LAYOUT}-featured[data-state=on]` },
				{ wait: `${GRID}:not(.is-pending)` },
				{ wait: PLACED },
				{ decoded: `${GRID} img` },
			],
			flatten,
		},
		"display-focus": {
			ariaOnly: true,
			actions: [...sheet, { focus: `${DISPLAY}-gallery` }],
		},
		"uploading-items": {
			actions: [
				...sheet,
				{ choose: { click: ADD, files: [FILE] } },
				{ wait: `${SLOT} > [data-upload-slot]` },
			],
			flatten,
		},
	},
} satisfies Story;
