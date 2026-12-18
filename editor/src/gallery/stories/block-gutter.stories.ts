import type { Action, Story } from "../registry";

const PARAGRAPH = ".ProseMirror > p:has-text('The second paragraph')";
const FIRST = ".ProseMirror > p:has-text('The first paragraph')";
const CLOSING = ".ProseMirror > p:has-text('The closing paragraph')";
const H1 = ".ProseMirror > h1";
const LONG = ".ProseMirror > h2";
const ITEM = ".ProseMirror > ul > li:has-text('Another list item')";
const CLOSING_ITEM = ".ProseMirror > ul > li:last-child";
const FIRST_ITEM = ".ProseMirror > ul > li:first-child";
const NESTED = ".ProseMirror li li";
const CALLOUT = ".ProseMirror [data-component=Callout]";
const CODE = ".ProseMirror .postkit-code";
const FOOTNOTE = ".ProseMirror section.footnotes li p";
const HEADER = ".ProseMirror table th";
const LAST_HEADER = ".ProseMirror table th:last-child";
const CODE_CHIP_WAIVER =
	"2026-11-20: the code block's 28-px language chip is Phase E code chrome (chrome §15, ui/code); the code state shows it because the pointer is on the block";
const TABLE_GRIP_WAIVE = {
	"hit-target: Block actions":
		"2026-11-20: at 720 a table's first row grip covers the bottom-right corner of the block grip's 32-px hit box; Phase E table chrome (chrome §12, §13.3) places the row grips; only the table states trip it, and the block-gutter contract checks the hit box on paragraphs at 720 and 1280",
};
const CAROUSEL = ".ProseMirror [data-component=Carousel] img";
const PANORAMA = ".ProseMirror [data-component=Panorama] img";
const GRIP = "[data-postkit-handle] [aria-haspopup=menu]";
const SETTLED_ON_CLOSING = `html:not([data-postkit-scrolling]) ${GRIP}[aria-description^="Paragraph: The closing"]`;
const MENU = "[role=menu][aria-label='Block actions']";
const PALETTE = "[data-postkit-palette=insert]";
const TOOLTIP = "[data-hint-tooltip]";
const DROP_LINE = ".postkit-drop-line";
const HOVERED =
	".ProseMirror > :is(p, h1, h2, ul, ol, pre, [data-component=Callout], .postkit-code):hover";

const on = (block: string): Action[] => [{ hover: block }, { wait: GRIP }];
const aimed = (block: string): Action[] => [...on(block), { hover: GRIP }];
const opened = (block: string): Action[] => [
	...on(block),
	{ click: GRIP },
	{ wait: MENU },
];

export default {
	id: "block-gutter",
	kind: "scene",
	group: "chrome",
	fixture: "gutter",
	capture: [
		"[data-postkit-handle]",
		`.postkit-chrome > .postkit-block-target, ${HOVERED}, [data-postkit-handle], ${DROP_LINE}`,
	],
	states: {
		rest: { actions: on(PARAGRAPH), widths: [720, 1280] },
		"hover-grip": { actions: aimed(PARAGRAPH), ariaOnly: true },
		"focus-grip": {
			actions: [...on(PARAGRAPH), { focus: GRIP }, { wait: TOOLTIP }],
		},
		"open-grip": { actions: opened(PARAGRAPH), ariaOnly: true },
		"insert-open": {
			actions: [
				...opened(PARAGRAPH),
				{ click: `${MENU} [role=menuitem]:has-text('Insert below')` },
				{ wait: PALETTE },
			],
		},
		dragging: {
			actions: [
				...on(PARAGRAPH),
				{
					drag: {
						from: GRIP,
						to: CLOSING_ITEM,
						toAt: { x: 80, y: 4 },
						hold: true,
					},
				},
				{ wait: DROP_LINE },
			],
		},
		"block-mode-head": {
			actions: [
				{ click: PARAGRAPH, at: { x: 40, y: 8 } },
				{ press: "Escape" },
				{ command: "block.extendDown" },
				{ wait: `${GRIP}[data-count]` },
			],
		},
		"heading-h1": { actions: on(H1), ariaOnly: true },
		"long-heading": { actions: aimed(LONG) },
		"list-item": { actions: on(ITEM), ariaOnly: true },
		"nested-item": { actions: aimed(NESTED) },
		callout: { actions: on(CALLOUT), ariaOnly: true },
		code: {
			actions: on(CODE),
			ariaOnly: true,
			waive: { "control-height: Code block language": CODE_CHIP_WAIVER },
		},
		footnote: { actions: aimed(FOOTNOTE), ariaOnly: true },
		"table-gutter-zone": {
			actions: aimed(HEADER),
			ariaOnly: true,
			waive: TABLE_GRIP_WAIVE,
		},
		"tooltip-grip": {
			actions: [...aimed(PARAGRAPH), { tick: 500 }, { wait: TOOLTIP }],
			widths: [720, 1280],
		},
		"after-scroll": {
			actions: [
				...on(FIRST),
				{ scroll: CLOSING },
				{ tick: 200 },
				{ wait: SETTLED_ON_CLOSING },
			],
		},
		"grip-on-image": { actions: on(CAROUSEL), widths: [720, 1600] },
		"gutter-paragraph": { actions: on(FIRST), widths: [720, 1280] },
		"gutter-list": {
			actions: on(FIRST_ITEM),
			widths: [720, 1280],
			ariaOnly: true,
		},
		"gutter-panorama-720": { actions: on(PANORAMA) },
		"gutter-table-overflow-720": {
			actions: [{ scroll: LAST_HEADER }, { tick: 200 }, ...on(HEADER)],
			waive: TABLE_GRIP_WAIVE,
		},
	},
} satisfies Story;
