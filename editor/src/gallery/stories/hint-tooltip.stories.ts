import type { Story } from "../registry";

const TRIGGER = "[data-slot=tool-button]";
const HOVER = [{ hover: TRIGGER }];

export default {
	id: "hint-tooltip",
	kind: "view",
	group: "chrome",
	view: () => import("../HintTooltipView.svelte"),
	states: {
		label: { props: { label: "More actions" }, actions: HOVER },
		"label-kbd": { props: { command: "mark.bold" }, actions: HOVER },
		"hint-line": {
			props: { command: "mark.link", hint: "Select text first" },
			actions: HOVER,
		},
		"with-sequence": {
			props: { label: "Insert above", keys: "Escape Shift-/" },
			actions: HOVER,
		},
		"disabled-reason": {
			props: {
				command: "mark.code",
				disabledReason: "Not available inside a code block",
			},
			actions: HOVER,
		},
		"long-label-wrap": {
			props: {
				command: "mark.link",
				label:
					"Link the selected words to a page, a section or a file that keeps its name",
			},
			actions: HOVER,
		},
		rest: { props: { command: "mark.bold" } },
	},
} satisfies Story;
