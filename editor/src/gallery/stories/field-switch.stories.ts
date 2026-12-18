import type { Story } from "../registry";

const ROW = "[data-gallery-capture] [role=switch]";

const row = (checked: boolean, over: Record<string, unknown> = {}) => ({
	id: "gallery-background",
	label: "Padded background",
	checked,
	onchange: () => {},
	class: "w-80",
	...over,
});

const described = (checked: boolean) =>
	row(checked, {
		id: "gallery-force-alt",
		label: "Show alt as caption",
		description:
			"Prints the alt text under the image. Turns on Padded background.",
	});

export default {
	id: "field-switch",
	kind: "view",
	group: "panels",
	view: () => import("../../ui/inspector/fields/SwitchField.svelte"),
	states: {
		off: { props: row(false) },
		on: { props: row(true) },
		hover: { props: row(false), actions: [{ hover: ROW }] },
		"focus-row": { props: row(true), actions: [{ focus: ROW }] },
		"with-description": { props: described(false) },
		"with-description-on": { props: described(true), ariaOnly: true },
		disabled: { props: row(false, { disabled: true }), ariaOnly: true },
	},
} satisfies Story;
