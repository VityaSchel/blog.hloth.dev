import type { Action, Story } from "../registry";

const SECOND = ".ProseMirror > p:has-text('The second paragraph')";
const CLOSING = ".ProseMirror > p:has-text('The closing paragraph')";
const BETWEEN = ".ProseMirror > p:has-text('The paragraph between')";
const ITEM = ".ProseMirror > ul > li:first-child";
const PIECE = ".postkit-block-selection > .postkit-block-piece";
const MARQUEE = ".postkit-block-selection > .postkit-marquee-piece";
const HINT = "[data-postkit-typing-hint]";
const HANDLE = "[data-postkit-handle]";
const GRIP = "[data-postkit-handle] [aria-haspopup=menu]";
const MENU = "[role=menu][aria-label='Block actions']";
const DROP_LINE = ".postkit-drop-line";
const ANNOUNCER = "[data-postkit-announcer]";
const ANNOUNCE_DELAY = 150;

const announced = (text: string): Action[] => [
	{ tick: ANNOUNCE_DELAY },
	{ wait: `${ANNOUNCER}:has-text("${text}")` },
];

const select = (block: string, more: number, says: string): Action[] => [
	{ click: block, at: { x: 40, y: 8 } },
	{ press: "Escape" },
	...Array.from({ length: more }, () => ({ press: "Shift+ArrowDown" })),
	{ wait: PIECE },
	{ hover: block },
	{ wait: HANDLE },
	...announced(says),
];

export default {
	id: "block-selection",
	kind: "scene",
	group: "chrome",
	fixture: "range",
	capture: [PIECE, MARQUEE, HINT, MENU, DROP_LINE, HANDLE, ANNOUNCER],
	masks: [".ProseMirror img"],
	states: {
		single: {
			actions: select(SECOND, 0, "Paragraph selected"),
			widths: [720, 1280],
		},
		"range-3": { actions: select(SECOND, 2, "3 blocks selected") },
		"range-with-image": {
			actions: select(CLOSING, 1, "2 blocks selected"),
		},
		"range-with-panorama": {
			actions: select(BETWEEN, 1, "2 blocks selected"),
			widths: [720, 1280, 1600],
		},
		"range-in-list": {
			actions: select(ITEM, 1, "2 blocks selected"),
			ariaOnly: true,
		},
		marquee: {
			actions: [
				{
					drag: {
						from: SECOND,
						at: { x: -20, y: 34 },
						to: CLOSING,
						toAt: { x: -16, y: 12 },
						hold: true,
					},
				},
				{ wait: PIECE },
				...announced("3 blocks selected"),
			],
		},
		"range-menu-open": {
			actions: [
				...select(SECOND, 1, "2 blocks selected"),
				{ press: "ControlOrMeta+/" },
				{ wait: `${MENU} [role=menuitem]:focus` },
			],
			ariaOnly: true,
		},
		"context-menu-open": {
			actions: [
				...select(SECOND, 1, "2 blocks selected"),
				{ contextmenu: SECOND, at: { x: 240, y: 12 } },
				{ wait: MENU },
			],
		},
		"dragging-range": {
			actions: [
				...select(SECOND, 1, "2 blocks selected"),
				{ hover: GRIP },
				{
					drag: {
						from: GRIP,
						to: CLOSING,
						toAt: { x: 120, y: 22 },
						hold: true,
					},
				},
				{ wait: DROP_LINE },
			],
		},
		"typing-hint": {
			actions: [
				...select(SECOND, 1, "2 blocks selected"),
				{ type: "x" },
				{ wait: HINT },
				{ wait: `${ANNOUNCER}:has-text("Press Enter to edit")` },
				{ hover: ITEM },
				{ hover: SECOND },
				{ wait: HANDLE },
				{ wait: HINT },
			],
		},
	},
} satisfies Story;
