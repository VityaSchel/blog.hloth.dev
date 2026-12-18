import type { Action, Story } from "../registry";

const PARAGRAPH = ".ProseMirror > p:has-text('The second paragraph')";
const SHORT = ".ProseMirror > p:has-text('The first paragraph')";
const QUOTE = ".ProseMirror > blockquote";
const EMBED = ".ProseMirror [data-component=Embed]";
const CLOSING = ".ProseMirror > p:has-text('The closing paragraph')";
const H1 = ".ProseMirror > h1";
const LONG = ".ProseMirror > h2";
const ITEM = ".ProseMirror > ul > li:has-text('Another list item')";
const CALLOUT = ".ProseMirror [data-component=Callout]";
const CODE = ".ProseMirror .postkit-code";
const FOOTNOTE = ".ProseMirror section.footnotes li p";
const HEADER = ".ProseMirror table th";
const CAROUSEL = ".ProseMirror [data-component=Carousel] img";
const PANORAMA = ".ProseMirror [data-component=Panorama] img";
const GRIP = "[data-postkit-handle] [aria-haspopup=menu]";
const MENU = "[role=menu][aria-label='Block actions']";
const SUB = "[role=menu][aria-label='Turn into']";
const TOOLTIP = "[data-hint-tooltip]";
const orMenu = (selector: string) =>
	`${selector}, body:not(:has(${selector})) ${MENU}`;
const ROW = (name: string) => `${MENU} [role=menuitem]:has-text('${name}')`;
const SETTLED = "html:not([data-postkit-scrolling])";

const open = (block: string): Action[] => [
	{ hover: block },
	{ wait: GRIP },
	{ click: GRIP },
	{ wait: MENU },
];

const byKey = (block: string): Action[] => [
	{ click: block },
	{ press: "ControlOrMeta+/" },
	{ wait: `${MENU} [role=menuitem]:focus` },
];

const range = (block: string): Action[] => [
	{ click: block },
	{ press: "Escape" },
	{ command: "block.extendDown" },
	{ command: "block.extendDown" },
	...open(block),
];

const aria = (actions: Action[]) => ({ actions, ariaOnly: true });

const TABLE_GRIP_WAIVE = {
	"hit-target: Block actions":
		"2026-11-20: at 720 a table's first row grip covers the bottom-right corner of the block grip's 32-px hit box; Phase E table chrome (chrome §12, §13.3) places the row grips; only the table state trips it, as in block-gutter",
};

const quoted: Action[] = [
	{ click: SHORT },
	{ command: "style.quote" },
	{ wait: QUOTE },
];

const embedded: Action[] = [
	{ click: CLOSING },
	{ press: "Escape" },
	{ press: "/" },
	{ type: "Embed" },
	{ press: "Enter" },
	{ wait: EMBED },
	{ press: "Escape" },
];

export default {
	id: "block-menu",
	kind: "scene",
	group: "chrome",
	fixture: "gutter",
	capture: ["[data-postkit-handle]", MENU, orMenu(SUB), orMenu(TOOLTIP)],
	states: {
		paragraph: { actions: open(PARAGRAPH), widths: [720, 1280] },
		"insert-below-row": {
			actions: [...open(PARAGRAPH), { hover: ROW("Insert below") }],
		},
		heading: aria(open(LONG)),
		"long-heading": { actions: open(LONG), widths: [720, 1280] },
		"first-block": aria(open(H1)),
		"last-block": aria(open(CLOSING)),
		"list-item": aria(open(ITEM)),
		quote: aria([...quoted, ...open(QUOTE)]),
		embed: aria([...embedded, ...open(EMBED)]),
		code: aria(open(CODE)),
		callout: aria(open(CALLOUT)),
		carousel: aria(open(CAROUSEL)),
		image: aria(open(PANORAMA)),
		footnote: aria(open(FOOTNOTE)),
		table: { ...aria(open(HEADER)), waive: TABLE_GRIP_WAIVE },
		"range-3": { actions: range(LONG) },
		"context-menu": {
			actions: [
				{ click: PARAGRAPH },
				{ press: "Escape" },
				{ contextmenu: PARAGRAPH, at: { x: 240, y: 12 } },
				{ wait: MENU },
			],
		},
		"range-mixed": aria(range(PARAGRAPH)),
		"keyboard-highlight": { actions: byKey(PARAGRAPH) },
		"hover-delete": {
			actions: [...open(PARAGRAPH), { hover: ROW("Delete") }],
		},
		"disabled-reason-tooltip": {
			actions: [
				...open(H1),
				{ hover: ROW("Move up") },
				{ tick: 50 },
				{ wait: TOOLTIP },
			],
		},
		"disabled-reason-keyboard": aria([
			...byKey(H1),
			{ press: "End" },
			{ press: "ArrowUp" },
			{ press: "ArrowUp" },
			{ tick: 50 },
			{ wait: TOOLTIP },
		]),
		"submenu-open": {
			actions: [...open(PARAGRAPH), { hover: ROW("Turn into") }, { wait: SUB }],
		},
		"near-bottom": {
			actions: [{ scroll: CLOSING }, { wait: SETTLED }, ...open(CLOSING)],
			widths: [720, 1280],
		},
	},
} satisfies Story;
