import type { Action, Story } from "../registry";

const STRIP = ".ProseMirror > .postkit-strip";
const ITEM = `${STRIP} > .postkit-component:nth-child(2)`;
const BELOW = '.ProseMirror > p:text-is("The closing paragraph.")';
const PEEK = "[data-postkit-peek]";
const OPEN = "[data-postkit-inspector]";
const SHOWN = `${PEEK}, ${OPEN}`;
const SETTLED = "html:not([data-postkit-scrolling]) [data-postkit-handle]";
const ROW = (index: number) =>
	`${OPEN} [data-carousel-row="${index}"] [data-carousel-item]`;
const ADD = `${OPEN} button:has-text("Add images or videos")`;
const FILE = { name: "IMG_4514.avif", from: "real-post/f0a77f269fae089b.avif" };

const atRest: Action[] = [
	{ scroll: STRIP },
	{ wait: `${STRIP}:not(.is-pending)` },
	{ gone: ".ProseMirror > .is-pending:has(~ .postkit-strip)" },
	{ decoded: `${STRIP} img` },
	{ scroll: STRIP },
];
const carousel: Action[] = [
	...atRest,
	{ click: STRIP, at: { x: 8, y: 100 } },
	{ wait: `${STRIP}.is-selected` },
	{ wait: SHOWN },
];
const item: Action[] = [
	...atRest,
	{ click: `${ITEM} img` },
	{ wait: `${ITEM}.is-selected` },
	{ wait: SHOWN },
	{ scroll: STRIP },
	{ hover: STRIP },
	{ wait: SETTLED },
	{ gone: `${STRIP} > .is-pending` },
	{ decoded: `${STRIP} img` },
];
const sheet: Action[] = [...carousel, { press: "Enter" }, { wait: ROW(0) }];

export default {
	id: "carousel",
	kind: "scene",
	group: "content",
	fixture: "selection",
	capture: [STRIP, SHOWN],
	masks: [
		`${STRIP} picture`,
		`${STRIP} [data-upload-slot] img`,
		`${OPEN} [data-slot=item-media]`,
		`${OPEN} [aria-hidden=true][style*=background-image]`,
		`${OPEN} [data-original-field]`,
	],
	states: {
		default: {
			widths: [720, 1280],
			actions: [...atRest, { scroll: BELOW }, { scroll: STRIP }],
			masks: [],
			flatten: [`${STRIP} img`],
		},
		"carousel-selected": { widths: [720, 1280], actions: carousel },
		"item-selected": { widths: [720, 1280], actions: item },
		"item-next": {
			ariaOnly: true,
			actions: [
				...item,
				{ press: "ArrowRight" },
				{
					wait: `${STRIP} > .postkit-component:nth-child(3).is-selected`,
				},
			],
		},
		"settings-list": { widths: [720, 1280], actions: sheet },
		"item-view": {
			widths: [720, 1280],
			actions: [
				...sheet,
				{ click: ROW(1) },
				{ wait: `${OPEN} #postkit-field-alt` },
			],
		},
		"item-view-last": {
			actions: [
				...sheet,
				{ click: ROW(2) },
				{ wait: `${OPEN} #postkit-field-alt` },
				{ wait: `${OPEN} #postkit-carousel-next[aria-disabled=true]` },
			],
		},
		"uploading-items": {
			actions: [
				...sheet,
				{ choose: { click: ADD, files: [FILE] } },
				{ wait: `${STRIP} [data-upload-phase]` },
				{ press: "Escape" },
			],
		},
	},
} satisfies Story;
