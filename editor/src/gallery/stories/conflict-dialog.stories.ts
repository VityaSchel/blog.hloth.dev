import type { Story } from "../registry";

const PHASE_D =
	"current UI; the conflict dialog of panels lane P uses 16 px dialog padding, the 12 px radius and the 2 px ring on its buttons";

const props = {
	label: "Changed elsewhere — choose a copy",
	visible: true,
	external: true,
	onload: () => {},
	onkeep: () => {},
};

export default {
	id: "conflict-dialog",
	kind: "view",
	group: "panels",
	view: () => import("../../ui/StatusBar.svelte"),
	capture: ["[role=alertdialog]"],
	waive: {
		"surface-radius": PHASE_D,
		"surface-padding": PHASE_D,
		"focus-ring: Keep mine": PHASE_D,
	},
	states: {
		open: { props },
		"keep-focused": {
			props,
			actions: [{ press: "Tab" }],
		},
	},
} satisfies Story;
