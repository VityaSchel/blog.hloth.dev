import type { Action, Story } from "../registry";

const FIRST = ".ProseMirror > p:nth-child(2)";
const CLOSING = ".ProseMirror > p:nth-child(5)";
const PALETTE = "[data-postkit-palette=slash]";
const LINE = ".ProseMirror > p:nth-child(3)";
const PALETTE_OR_LINE = `body:has(${PALETTE}) ${PALETTE}, body:not(:has(${PALETTE})) ${LINE}`;
const SETTLED = `${PALETTE}:not(:has([role=status][data-pending]))`;

const after = (block: string, text: string): Action[] => {
	const select = { in: block, text, collapse: "end" as const };
	return [{ select }, { press: "Enter" }];
};

const typed = (query: string, block = FIRST, text = "short."): Action[] => [
	...after(block, text),
	{ type: `/${query}` },
];

const settle = (actions: Action[]): Action[] => [...actions, { wait: SETTLED }];

const shown = (query: string): Action[] =>
	settle([...typed(query), { wait: PALETTE }]);

const erase = (times: number): Action[] =>
	Array.from({ length: times }, () => ({ press: "Backspace" }));

export default {
	id: "slash-palette",
	kind: "scene",
	group: "chrome",
	fixture: "small",
	capture: [LINE, PALETTE_OR_LINE],
	states: {
		open: { actions: shown(""), widths: [720, 1280] },
		"slash-open-720": { actions: shown(""), ariaOnly: true },
		filtered: { actions: shown("ta") },
		"fuzzy-no-highlight": { actions: shown("ote") },
		keyboard: {
			actions: settle([
				...shown(""),
				{ press: "ArrowDown" },
				{ press: "ArrowDown" },
				{ press: "ArrowDown" },
			]),
		},
		"no-match-1": { actions: shown("tax") },
		"no-match-2": { actions: shown("taxz"), ariaOnly: true },
		"closed-after-miss": {
			actions: [...typed("taxzz"), { gone: PALETTE }],
			ariaOnly: true,
		},
		"reopened-after-erase": {
			actions: settle([...typed("taxzz"), ...erase(5), { wait: PALETTE }]),
			ariaOnly: true,
		},
		escaped: {
			actions: [...shown("tax"), { press: "Escape" }, { gone: PALETTE }],
			ariaOnly: true,
		},
		"flipped-above": {
			actions: settle([...typed("", CLOSING, "paragraph."), { wait: PALETTE }]),
			widths: [720, 1280],
		},
		emoji: {
			actions: [
				...shown("emoji"),
				{ press: "Enter" },
				{ wait: `${PALETTE} [data-slot=command-input]` },
			],
		},
	},
} satisfies Story;
