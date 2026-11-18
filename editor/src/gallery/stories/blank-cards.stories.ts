import type { Story, StoryState } from "../registry";

const CARD = "[data-blank-card]";

const card = (
	kind: string,
	extra: Record<string, unknown> = {},
	actions: StoryState["actions"] = [],
): StoryState => ({
	props: {
		kind,
		class: kind === "carousel" ? "w-[320px]" : "w-[480px]",
		onaction: () => {},
		onurl: () => {},
		onleave: () => {},
		...extra,
	},
	actions: [{ wait: CARD }, ...(actions ?? [])],
});

export default {
	id: "blank-cards",
	kind: "view",
	group: "content",
	view: () => import("../../ui/content/ContentEmpty.svelte"),
	capture: [CARD],
	states: {
		image: card("image"),
		video: card("video"),
		carousel: card("carousel"),
		panorama: card("panorama"),
		embed: card("embed"),
		"embed-invalid": card("embed", {
			draft: "youtube.com/watch?v=dQw4w9WgXcQ",
			invalid: true,
		}),
		richlink: card("richlink"),
		attachments: card("attachments"),
		hover: card("image", {}, [{ hover: CARD }]),
		selected: card("image", { selected: true }),
		"selected-embed": card("embed", { selected: true }),
		"dragover-3": card("image", {
			drag: { text: "Drop to add 3 images", invalid: false },
		}),
		"dragover-untyped": {
			...card("image", {
				drag: { text: "Drop to add files", invalid: false },
			}),
			ariaOnly: true,
		},
		"dragover-invalid": card("image", {
			drag: { text: "Images only", invalid: true },
		}),
		"focus-button": card("image", {}, [{ focus: `${CARD} button` }]),
		"focus-input": card("embed", { selected: true }, [
			{ focus: `${CARD} input` },
			{ type: "https://youtu.be/dQw4w9WgXcQ" },
		]),
	},
} satisfies Story;
