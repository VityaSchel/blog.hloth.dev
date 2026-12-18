import type { Action, Story } from "../registry";

const RAW = ".ProseMirror .postkit-opaque";
const GRIP = "[data-postkit-handle] [aria-haspopup=menu]";
const PHASE_E =
	"current UI; the source dialog is redesigned by panels lane P (16 px dialog padding, 12 px radius, 2 px ring) and the grip moves 10 px in (option B)";
const SOURCE = "[aria-label='Block source']";

const open: Action[] = [
	{ hover: RAW },
	{ click: GRIP },
	{ click: "[role=menuitem]:has-text('Edit source')" },
	{ wait: SOURCE },
];

export default {
	id: "source-dialog",
	kind: "scene",
	group: "panels",
	fixture: "components",
	widths: [720, 1280],
	capture: [SOURCE],
	waive: {
		"surface-radius": PHASE_E,
		"surface-padding": PHASE_E,
		"focus-ring: Block source": PHASE_E,
		"viewport-gutter: Insert below": PHASE_E,
	},
	states: {
		open: { actions: open },
	},
} satisfies Story;
