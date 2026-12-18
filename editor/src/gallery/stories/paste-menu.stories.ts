import type { Action, Story } from "../registry";

const FIRST = ".ProseMirror > p:nth-child(2)";
const HEADING = ".ProseMirror > h2";
const MENU = "[data-postkit-paste-menu]";
const PASTED = ".ProseMirror > :has(> a[href^='https://'])";
const YOUTUBE = "https://www.youtube.com/watch?v=SaXj8yW1Sps";
const EXAMPLE = "https://example.org";

const onNewLine = (url: string): Action[] => [
	{ scroll: FIRST },
	{ select: { in: FIRST, text: "short.", collapse: "end" } },
	{ press: "Enter" },
	{ paste: url },
	{ wait: MENU },
];

const keyed = (...keys: string[]): Action[] =>
	keys.map((key): Action => ({ press: key }));

export default {
	id: "paste-menu",
	kind: "scene",
	group: "chrome",
	contract: "paste-url",
	fixture: "small",
	capture: [PASTED, MENU],
	states: {
		"link-and-card": { actions: onNewLine(EXAMPLE) },
		"all-three": { actions: onNewLine(YOUTUBE), widths: [720, 1280] },
		highlighted: {
			actions: [
				...onNewLine(YOUTUBE),
				...keyed("ArrowDown", "ArrowDown"),
				{ wait: `${MENU} [aria-selected=true]` },
			],
		},
		"in-sentence": {
			actions: [
				{ select: { in: FIRST, text: "first", collapse: "end" } },
				{ paste: YOUTUBE },
				{ wait: MENU },
			],
			ariaOnly: true,
		},
		"link-only": {
			actions: [
				{ select: { in: HEADING, text: "heading", collapse: "end" } },
				{ paste: YOUTUBE },
				{ wait: `${HEADING} a` },
				{ gone: MENU },
			],
			ariaOnly: true,
		},
	},
} satisfies Story;
