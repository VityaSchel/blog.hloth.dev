import type { Story } from "../registry";

const props = (label: string) => ({
	label,
	visible: true,
	external: false,
	onload: () => {},
	onkeep: () => {},
});

export default {
	id: "status-pill",
	kind: "view",
	group: "panels",
	view: () => import("../../ui/StatusBar.svelte"),
	capture: [".postkit-status"],
	states: {
		saving: { props: props("Saving…") },
		conflict: { props: props("Changed elsewhere — choose a copy") },
		diverged: { props: props("Out of sync — reloading") },
	},
} satisfies Story;
