import type { Action, Story } from "../registry";

const IMAGE = '.ProseMirror > [data-component="Image"]';
const STRIP = ".ProseMirror > .postkit-strip";
const ITEM = `${STRIP} > .postkit-component:nth-child(2) img`;
const PEEK = "[data-postkit-peek]";
const OPEN = "[data-postkit-inspector]";
const SHOWN = `${PEEK}, ${OPEN}`;
const FIELD = `${OPEN} [data-slot=inspector-body] :focus`;

const clickImage: Action[] = [
	{ scroll: IMAGE },
	{ click: `${IMAGE} img` },
	{ wait: SHOWN },
];

const clickCarousel: Action[] = [
	{ scroll: STRIP },
	{ click: STRIP, at: { x: 8, y: 100 } },
	{ wait: SHOWN },
];

export default {
	id: "inspector-shell",
	kind: "scene",
	group: "panels",
	fixture: "selection",
	capture: [SHOWN],
	masks: [
		`${OPEN} [data-carousel-row] [aria-hidden=true][style*=background-image]`,
	],
	maxDiffPixelRatio: 0.001,
	states: {
		"image-click": { widths: [720, 1280, 1600], actions: clickImage },
		"image-open": {
			widths: [720, 1280],
			actions: [...clickImage, { press: "Enter" }, { wait: FIELD }],
		},
		"second-click": {
			ariaOnly: true,
			actions: [...clickImage, { click: `${IMAGE} img` }, { wait: OPEN }],
		},
		"escape-collapses": {
			ariaOnly: true,
			actions: [
				...clickImage,
				{ press: "Enter" },
				{ wait: FIELD },
				{ press: "Escape" },
				{ wait: PEEK },
			],
		},
		"carousel-click": { widths: [720, 1280], actions: clickCarousel },
		"carousel-open": {
			actions: [...clickCarousel, { press: "Enter" }, { wait: OPEN }],
		},
		"item-click": {
			ariaOnly: true,
			actions: [{ scroll: STRIP }, { click: ITEM }, { wait: PEEK }],
		},
	},
} satisfies Story;
