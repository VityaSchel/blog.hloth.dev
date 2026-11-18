import type { Action, Story } from "../registry";

const SECOND = ".ProseMirror > p:nth-child(3)";
const ITEM = ".ProseMirror > ul > li:first-child";
const PIECE = ".postkit-block-selection > .postkit-block-piece";
const HINT = "[data-postkit-typing-hint]";
const HANDLE = "[data-postkit-handle]";
const ANNOUNCER = "[data-postkit-announcer]";
const ANNOUNCE_DELAY = 150;
const PHASE_D =
	"current UI; the Phase D gutter (option B, chrome lane C) has one 24 × 24 grip with a 32 hit area, 10 px from the edge";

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
	fixture: "small",
	capture: [`${PIECE}, ${HINT}`, HANDLE, ANNOUNCER],
	waive: {
		"hit-target: Block actions": PHASE_D,
		"hit-target: Insert below": PHASE_D,
		"viewport-gutter: Insert below": PHASE_D,
	},
	states: {
		single: {
			actions: select(SECOND, 0, "Paragraph selected"),
			widths: [720, 1280],
		},
		"range-3": { actions: select(SECOND, 2, "3 blocks selected") },
		"range-in-list": {
			actions: select(ITEM, 1, "2 blocks selected"),
			ariaOnly: true,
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
