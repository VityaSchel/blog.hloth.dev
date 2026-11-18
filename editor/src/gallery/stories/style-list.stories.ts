import type { Action, Story } from "../registry";

const PARAGRAPH = ".ProseMirror > p:has-text('The second paragraph')";
const FIRST = ".ProseMirror > p:has-text('The first paragraph')";
const LONG = ".ProseMirror > h2";
const H4 = ".ProseMirror > h4";
const QUOTE = ".ProseMirror > blockquote";
const GRIP = "[data-postkit-handle] [aria-haspopup=menu]";
const MENU = "[role=menu][aria-label='Block actions']";
const SUB = "[role=menu][aria-label='Turn into']";
const TOOLTIP = "[data-hint-tooltip]";
const ITEM = ".ProseMirror > ul > li:has-text('Another list item')";
const CODE_ROW = "[role=menuitemradio]:has-text('Code block')";
const orMenu = (selector: string) =>
	`${selector}, body:not(:has(${selector})) ${MENU}`;
const TURN_INTO = `${MENU} [role=menuitem]:has-text('Turn into')`;

const open = (block: string): Action[] => [
	{ hover: block },
	{ wait: GRIP },
	{ click: GRIP },
	{ wait: MENU },
];

const listed = (block: string): Action[] => [
	...open(block),
	{ hover: TURN_INTO },
	{ wait: SUB },
];

const range = (from: string, block: string, steps = 1): Action[] => [
	{ click: from },
	{ press: "Escape" },
	...Array.from(
		{ length: steps },
		(): Action => ({ command: "block.extendDown" }),
	),
	...open(block),
];

export default {
	id: "style-list",
	kind: "scene",
	group: "chrome",
	contract: "block-menu",
	fixture: "gutter",
	capture: [MENU, orMenu(SUB), orMenu(TOOLTIP)],
	states: {
		"paragraph-checked": { actions: listed(PARAGRAPH), widths: [720, 1280] },
		"heading4-checked": {
			actions: [
				{ click: FIRST },
				{ command: "style.heading4" },
				{ wait: H4 },
				{ hover: PARAGRAPH },
				...listed(H4),
			],
			ariaOnly: true,
		},
		wrapper: {
			actions: [
				{ click: FIRST },
				{ command: "style.quote" },
				{ wait: QUOTE },
				{ click: QUOTE, at: { x: 4, y: 8 } },
				{ tick: 250 },
				{ wait: GRIP },
				{ click: GRIP },
				{ wait: MENU },
				{ hover: TURN_INTO },
				{ wait: SUB },
			],
		},
		keyboard: {
			actions: [
				{ click: PARAGRAPH },
				{ press: "ControlOrMeta+/" },
				{ press: "ArrowDown" },
				{ press: "ArrowRight" },
				{ wait: `${SUB} [aria-checked=true]:focus` },
			],
		},
		hover: {
			actions: [
				...listed(PARAGRAPH),
				{ hover: `${SUB} [role=menuitemradio]:has-text('Quote')` },
			],
			ariaOnly: true,
		},
		range: {
			actions: [
				...range(FIRST, PARAGRAPH),
				{ hover: TURN_INTO },
				{ wait: SUB },
			],
			ariaOnly: true,
		},
		mixed: {
			actions: [...range(LONG, LONG), { hover: TURN_INTO }, { wait: SUB }],
		},
		"disabled-row": {
			actions: [
				...listed(ITEM),
				{ focus: `${SUB} ${CODE_ROW}` },
				{ tick: 50 },
				{ wait: TOOLTIP },
			],
		},
		"range-mixed-disabled": {
			actions: [
				...range(PARAGRAPH, PARAGRAPH),
				{ hover: TURN_INTO },
				{ tick: 50 },
				{ wait: TOOLTIP },
			],
		},
	},
} satisfies Story;
