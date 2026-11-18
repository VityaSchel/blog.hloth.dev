import type { Action, Story } from "../registry";

const OPENING = ".ProseMirror > p:first-of-type";
const SHELL =
	"current UI; the toolbar draws its own box inside a bare popover wrapper, the Phase E toolbar shell (panels lane P) is one surface";
const TOOLBAR = "[role=toolbar]:not([aria-label='Block handle'])";

const select = (text: string): Action[] => [
	{ click: OPENING },
	{ select: { in: OPENING, text } },
	{ wait: TOOLBAR },
];

export default {
	id: "formatting-toolbar",
	kind: "scene",
	group: "panels",
	fixture: "components",
	capture: [OPENING, TOOLBAR],
	waive: {
		"surface-radius: [role=presentation]": SHELL,
		"surface-padding: [role=presentation]": SHELL,
	},
	states: {
		idle: { actions: select("opening paragraph"), widths: [720, 1280] },
		pressed: { actions: select("bold words") },
		tooltip: {
			actions: [
				...select("opening paragraph"),
				{ hover: `${TOOLBAR} [aria-label=Bold]` },
				{ wait: "[data-slot=tooltip-content]" },
			],
		},
		"in-link": { actions: select("the blog") },
	},
} satisfies Story;
