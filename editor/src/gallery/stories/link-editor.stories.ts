import type { Action, Story } from "../registry";

const OPENING = ".ProseMirror > p:first-of-type";
const PHASE_E =
	"current UI; the Phase E link editor (panels lane P) uses the 12 px surface radius, 12 px padding and the 2 px ring, and drops the bare toolbar wrapper";
const POPOVER = "[role=dialog][aria-label=Link]";

const open = (text: string): Action[] => [
	{ click: OPENING },
	{ select: { in: OPENING, text } },
	{ wait: "[role=toolbar]:not([aria-label='Block handle'])" },
	{ press: "ControlOrMeta+k" },
	{ wait: POPOVER },
];

export default {
	id: "link-editor",
	kind: "scene",
	group: "panels",
	fixture: "components",
	capture: [OPENING, POPOVER],
	waive: {
		"surface-radius": PHASE_E,
		"surface-padding": PHASE_E,
		"focus-ring: Link URL": PHASE_E,
	},
	states: {
		empty: { actions: open("opening paragraph"), widths: [720, 1280] },
		keyed: {
			actions: [
				...open("opening paragraph"),
				{ type: "https://example.org/a" },
			],
		},
		existing: { actions: open("the blog") },
	},
} satisfies Story;
