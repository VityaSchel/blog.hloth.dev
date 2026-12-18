import type { Story } from "../registry";

const AREA = "[data-gallery-capture] textarea";
const LONG =
	"A tabby cat asleep on a sunny windowsill, one paw over its eyes, with a stack of library books and a mug of cold tea beside it. Behind the glass a tram passes in the rain, and a red umbrella crosses the street below. The reflections of the room overlap the street, so the cat seems to sleep above the city.";

const alt = (value: string, over: Record<string, unknown> = {}) => ({
	id: "gallery-alt",
	label: "Alt text",
	value,
	description:
		"Describe what the image shows. Leave empty only for decorative images.",
	placeholder: "Describe what the image shows",
	emptyWarning: "Empty alt hides this image from screen readers.",
	oncommit: () => {},
	class: "w-80",
	...over,
});

export default {
	id: "field-prose",
	kind: "view",
	group: "panels",
	view: () => import("../../ui/inspector/fields/ProseField.svelte"),
	states: {
		"empty-warning": { props: alt("") },
		filled: { props: alt("A tabby cat asleep on a sunny windowsill") },
		"long-wraps": { props: alt(LONG) },
		focus: {
			props: alt("A tabby cat asleep on a sunny windowsill"),
			actions: [{ focus: AREA }, { press: "ControlOrMeta+End" }],
		},
		typing: {
			props: alt(""),
			actions: [{ focus: AREA }, { type: "A tabby cat asleep" }],
			ariaOnly: true,
		},
		multiline: {
			props: alt("First line\nSecond line", {
				id: "gallery-caption",
				label: "Caption",
				description: "Shown under the image. ⌘↵ commits.",
				placeholder: "Add a caption",
				emptyWarning: undefined,
				multiline: true,
			}),
			ariaOnly: true,
		},
	},
} satisfies Story;
