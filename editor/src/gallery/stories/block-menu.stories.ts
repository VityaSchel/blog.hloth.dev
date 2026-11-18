import type { Action, Story } from "../registry";

const PARAGRAPH = ".ProseMirror > p:nth-child(3)";
const HEADING = ".ProseMirror > h2";
const ITEM = ".ProseMirror > ul > li:nth-child(2)";
const GRIP = "[data-postkit-handle] [aria-haspopup=menu]";
const MENU = "[role=menu][aria-label='Block actions']";
const PHASE_D =
	"current UI; the Phase D block menu (chrome lane C) uses MenuRow rows of 32 px with Kbd chords and a 32 hit area grip";

const open = (block: string): Action[] => [
	{ hover: block },
	{ click: GRIP },
	{ wait: MENU },
];

export default {
	id: "block-menu",
	kind: "scene",
	group: "chrome",
	fixture: "small",
	capture: ["[data-postkit-handle]", MENU],
	waive: {
		"hit-target: Block actions": PHASE_D,
		"hit-target: Insert below": PHASE_D,
		"viewport-gutter: Insert below": PHASE_D,
		"surface-radius: Block actions": PHASE_D,
	},
	states: {
		paragraph: { actions: open(PARAGRAPH), widths: [720, 1280] },
		heading: { actions: open(HEADING) },
		"list-item": { actions: open(ITEM) },
		"turn-into": {
			actions: [
				...open(PARAGRAPH),
				{ hover: `${MENU} [role=menuitem]:has-text('Turn into')` },
				{ wait: "[data-slot=dropdown-menu-sub-content]" },
			],
		},
		"destructive-hover": {
			actions: [
				...open(PARAGRAPH),
				{ hover: `${MENU} [role=menuitem]:has-text('Delete')` },
			],
		},
		keyboard: { actions: [...open(PARAGRAPH), { press: "ArrowDown" }] },
	},
} satisfies Story;
