import type { Action, Story } from "../registry";

const IMAGE = ".ProseMirror > [data-component=Image]";
const GRID = ".ProseMirror > [data-component=Gallery]";
const SLOT = `${GRID} > [data-postkit-slot]`;
const ITEM = `${SLOT} > [data-component]:nth-child(2)`;
const PEEK = "[data-postkit-peek]";
const OPEN = "[data-postkit-inspector]";
const SHOWN = `${PEEK}, ${OPEN}`;
const flatten = [`${IMAGE} img`, `${GRID} img`];
const media = [
	`${OPEN} [data-slot=item-media]`,
	`${OPEN} [aria-hidden=true][style*=background-image]`,
	`${OPEN} [data-original-field]`,
];
const imageFields = [
	`${OPEN} [role=radiogroup][aria-labelledby=postkit-field-display-as-label]`,
	`${OPEN} [data-image-position]`,
];

const atRest: Action[] = [
	{ scroll: IMAGE },
	{ wait: `${IMAGE} details[inert]` },
	{ wait: `${SLOT} > [data-postkit-cell="1"]` },
	{ wait: `${GRID} [data-postkit-item="1"] details[inert]` },
	{ decoded: `${IMAGE} img` },
	{ decoded: `${GRID} img` },
	{ scroll: IMAGE },
];
const image: Action[] = [
	...atRest,
	{ click: `${IMAGE} img` },
	{ wait: `${IMAGE}.is-selected` },
	{ wait: SHOWN },
];
const item: Action[] = [
	...atRest,
	{ click: ITEM },
	{ wait: `${ITEM}.is-selected` },
	{ wait: `${GRID} [data-postkit-item="1"][data-postkit-reveal]` },
	{ wait: SHOWN },
];

export default {
	id: "image-blur",
	kind: "scene",
	group: "content",
	fixture: "blur",
	capture: [IMAGE, GRID, SHOWN],
	masks: media,
	states: {
		default: { widths: [720, 1280], actions: atRest, flatten },
		"image-selected": {
			widths: [720, 1280],
			actions: image,
			flatten,
			masks: [...media, ...imageFields],
		},
		"image-settings": {
			ariaOnly: true,
			actions: [
				...image,
				{ press: "Enter" },
				{ wait: `${OPEN} [role=switch][aria-checked=true]` },
			],
		},
		"item-selected": { widths: [720, 1280], actions: item, flatten },
	},
} satisfies Story;
