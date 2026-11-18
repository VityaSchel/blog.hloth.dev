import type { Story } from "../registry";

const PARAGRAPH = ".ProseMirror > p:nth-child(3)";
const HEADING = ".ProseMirror > h2";
const GRIP = "[data-postkit-handle] [aria-haspopup=menu]";
const PHASE_D =
	"current UI; the Phase D gutter (option B, chrome lane C) has one 24 × 24 grip with a 32 hit area, 10 px from the edge";

export default {
	id: "block-gutter",
	kind: "scene",
	group: "chrome",
	fixture: "small",
	widths: [720, 1280],
	capture: [PARAGRAPH, HEADING, "[data-postkit-handle]"],
	waive: {
		"hit-target: Block actions": PHASE_D,
		"hit-target: Insert below": PHASE_D,
		"viewport-gutter: Insert below": PHASE_D,
	},
	states: {
		rest: { actions: [{ hover: PARAGRAPH }] },
		hover: { actions: [{ hover: PARAGRAPH }, { hover: GRIP }] },
		heading: { actions: [{ hover: HEADING }] },
	},
} satisfies Story;
