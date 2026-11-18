import type { Action, Story } from "../registry";

const SECOND = ".ProseMirror > p:nth-child(3)";
const CLOSING = ".ProseMirror > p:nth-child(5)";
const ITEM = ".ProseMirror > ul > li:first-child";
const PALETTE = "[data-postkit-palette=insert]";
const ROW = (id: string) => `${PALETTE} [data-value=${id}]`;

const from = (block: string, command = "block.insertBelow"): Action[] => [
	{ click: block, at: { x: 40, y: 8 } },
	{ press: "Escape" },
	{ command },
	{ wait: PALETTE },
];

const open = from(SECOND);

export default {
	id: "insert-palette",
	kind: "scene",
	group: "chrome",
	fixture: "small",
	capture: [PALETTE],
	waive: {
		"viewport-gutter: Insert below":
			"2026-11-20: the block handle under the palette still has today's + button 3 px from the edge; option B removes it (lane C item C2, plan §5)",
	},
	states: {
		open: { actions: open, widths: [720, 1280] },
		"hover-row": { actions: [...open, { hover: ROW("video") }] },
		"keyboard-row": {
			actions: [
				...open,
				{ press: "ArrowDown" },
				{ press: "ArrowDown" },
				{ press: "ArrowDown" },
			],
			ariaOnly: true,
		},
		filtered: { actions: [...open, { type: "ta" }] },
		"long-query": {
			actions: [...open, { type: "a picture of the harbour at night" }],
			ariaOnly: true,
		},
		empty: { actions: [...open, { type: "taz" }] },
		"scrolled-end": { actions: [...open, { press: "End" }] },
		"upload-row": {
			actions: [...open, { press: "ArrowDown" }, { press: "ArrowDown" }],
		},
		above: { actions: from(SECOND, "block.insertAbove") },
		"flipped-above": { actions: from(CLOSING) },
		"edge-720": { actions: from(ITEM), widths: [720, 1280] },
	},
} satisfies Story;
