import type { Action, Story } from "../registry";

const STRIP = ".ProseMirror > [data-component=Carousel]";
const GRID = ".ProseMirror > [data-component=Gallery]";
const SLOT = `${GRID} > [data-postkit-slot]`;
const CELL = (index: number) =>
	`${SLOT} > [data-component]:nth-child(${index})`;
const SLIDE = (index: number) => `${STRIP} > figure:nth-child(${index}) img`;
const CLOSING = '.ProseMirror > p:text-is("The closing paragraph.")';
const PICKED = ".is-picked";
const PREVIEW = "[data-postkit-item-preview]";
const DROP_LINE = ".postkit-drop-line";
const MARKER = ".postkit-carousel-marker";
const ANNOUNCER = "[data-postkit-announcer]";
const flatten = [`${STRIP} img`, `${GRID} img`, `${PREVIEW} > div`];

const atRest: Action[] = [
	{ scroll: GRID },
	{ wait: `${SLOT} > [data-postkit-cell="2"]` },
	{ decoded: `${STRIP} img` },
	{ decoded: `${GRID} img` },
];
const cells: Action[] = [
	...atRest,
	{ click: CELL(2) },
	{ wait: `${CELL(2)}.is-selected` },
	{ press: "Shift+ArrowRight" },
	{ wait: `${CELL(3)}${PICKED}` },
	{ tick: 150 },
	{ wait: `${ANNOUNCER}:has-text("2 of 3 items selected")` },
];
const slides: Action[] = [
	...atRest,
	{ scroll: STRIP },
	{ click: SLIDE(1) },
	{ press: "Shift+ArrowRight" },
	{ wait: `${STRIP} > figure:nth-child(2)${PICKED}` },
];

export default {
	id: "album-items",
	kind: "scene",
	group: "content",
	fixture: "items",
	contract: "gallery",
	capture: [STRIP, GRID, PREVIEW, DROP_LINE, MARKER],
	states: {
		"gallery-picked": { widths: [720, 1280], actions: cells, flatten },
		"carousel-picked": { actions: slides, flatten },
		"drag-out": {
			actions: [
				...cells,
				{
					drag: {
						from: CELL(3),
						to: CLOSING,
						toAt: { x: 60, y: -14 },
						hold: true,
					},
				},
				{ wait: PREVIEW },
				{ wait: DROP_LINE },
			],
			flatten,
		},
		"drag-into": {
			actions: [
				...slides,
				{
					drag: {
						from: SLIDE(2),
						to: CELL(2),
						toAt: { x: 16, y: 40 },
						hold: true,
					},
				},
				{ wait: PREVIEW },
				{ wait: MARKER },
			],
			flatten,
		},
	},
} satisfies Story;
