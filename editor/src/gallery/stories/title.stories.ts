import type { Action, Story } from "../registry";

const TITLE = ".postkit-title [aria-label=Title]";
const LONG =
	"A title long enough to wrap onto a second and then a third line while the author keeps typing it";

const TOOLBAR = "[data-slot=popover-content][role=presentation]";

const clear: Action[] = [
	{ click: TITLE },
	{ press: "ControlOrMeta+a" },
	{ wait: TOOLBAR },
	{ press: "Backspace" },
	{ gone: TOOLBAR },
];

export default {
	id: "title",
	kind: "scene",
	group: "content",
	fixture: "small",
	capture: [".postkit-title"],
	waive: {
		"viewport-gutter: Insert below":
			"current UI; the Phase D gutter (option B, chrome lane C) puts the grip 10 px from the edge",
	},
	states: {
		default: { actions: [{ scroll: ".postkit-title" }] },
		focus: {
			actions: [{ click: TITLE }, { scroll: ".postkit-title" }],
			ariaOnly: true,
		},
		"empty-focus": {
			actions: [...clear, { scroll: ".postkit-title" }],
			ariaOnly: true,
		},
		empty: {
			actions: [
				...clear,
				{ click: ".ProseMirror > p:last-child" },
				{ scroll: ".postkit-title" },
				{ hover: ".postkit-title" },
			],
		},
		"long-focused": {
			actions: [...clear, { type: LONG }, { scroll: ".postkit-title" }],
			widths: [720, 1280],
		},
	},
} satisfies Story;
