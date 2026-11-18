import type { Action, Story } from "../registry";

const IMAGE = '.ProseMirror > [data-component="Image"]';
const STRIP = ".ProseMirror > .postkit-strip";
const ITEM = `${STRIP} > .postkit-component:nth-child(2)`;
const BELOW_IMAGE =
	'.ProseMirror > p:text-is("The paragraph before the carousel.")';
const BELOW_STRIP = '.ProseMirror > p:text-is("The closing paragraph.")';

const GUTTER =
	"2026-11-20: the block handle's Insert below button sits 3 px from the viewport edge at 720 (chrome lane C, option B gutter, plan section 5)";

const settled = (selected: string, below: string): Action[] => [
	{ wait: `${selected}.is-selected` },
	{ scroll: below },
];

export default {
	id: "component-selection",
	kind: "scene",
	group: "content",
	fixture: "selection",
	capture: [
		`${IMAGE}.is-selected, ${STRIP}:is(.is-selected, :has(> .is-selected))`,
	],
	waive: { "viewport-gutter: Insert below": GUTTER },
	states: {
		image: {
			actions: [
				{ scroll: IMAGE },
				{ click: `${IMAGE} img` },
				...settled(IMAGE, BELOW_IMAGE),
			],
		},
		carousel: {
			actions: [
				{ scroll: STRIP },
				{ click: STRIP, at: { x: 8, y: 100 } },
				...settled(STRIP, BELOW_STRIP),
			],
		},
		item: {
			actions: [
				{ scroll: STRIP },
				{ click: `${ITEM} img` },
				...settled(ITEM, BELOW_STRIP),
			],
		},
	},
} satisfies Story;
