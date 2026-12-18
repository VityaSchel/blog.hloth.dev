import type { Story } from "../registry";

const INPUT = "[data-gallery-capture] input";
const MISSING = "Add a URL to render this embed";

const field = (over: Record<string, unknown> = {}) => ({
	id: "gallery-service",
	label: "Service",
	value: "",
	description: "Shown on the load button. Detected from the URL when empty.",
	placeholder: "Detected from the URL",
	oncommit: () => {},
	class: "w-80",
	...over,
});

const url = (value: string) =>
	field({
		id: "gallery-url",
		label: "URL",
		value,
		description: undefined,
		placeholder: "https://youtube.com/watch?v=…",
		validate: (text: string) => (text ? null : MISSING),
	});

export default {
	id: "field-text",
	kind: "view",
	group: "panels",
	view: () => import("../../ui/inspector/fields/TextField.svelte"),
	states: {
		empty: { props: field() },
		filled: { props: field({ value: "youtube" }) },
		"long-value": {
			props: field({
				value:
					"A service name long enough to scroll inside the input instead of wrapping",
			}),
			ariaOnly: true,
		},
		focus: {
			props: field({ value: "youtube" }),
			actions: [{ focus: INPUT }],
		},
		"invalid-escape": {
			props: url("https://youtu.be/x"),
			actions: [
				{ focus: INPUT },
				{ press: "ControlOrMeta+a" },
				{ press: "Backspace" },
				{ press: "Escape" },
			],
		},
		"invalid-blurred": {
			props: url("https://youtu.be/x"),
			actions: [
				{ focus: INPUT },
				{ press: "ControlOrMeta+a" },
				{ press: "Backspace" },
				{ click: "body", at: { x: 600, y: 600 } },
			],
		},
		disabled: { props: field({ value: "spotify", disabled: true }) },
	},
} satisfies Story;
