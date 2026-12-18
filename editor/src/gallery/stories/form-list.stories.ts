import type { Action, Story } from "../registry";

const IMAGE = ".ProseMirror > [data-component=Image] img";
const CAROUSEL = ".ProseMirror [data-component=Carousel] img";
const GRIP = "[data-postkit-handle] [aria-haspopup=menu]";
const MENU = "[role=menu][aria-label='Block actions']";
const SUB = "[role=menu][aria-label='Turn into']";
const TOOLTIP = "[data-hint-tooltip]";
const ABOVE_CAROUSEL = ".ProseMirror > p:has-text('Spacer line seven')";
const orMenu = (selector: string) =>
	`${selector}, body:not(:has(${selector})) ${MENU}`;
const TURN_INTO = `${MENU} [role=menuitem]:has-text('Turn into')`;

const listed = (block: string): Action[] => [
	{ hover: block },
	{ wait: GRIP },
	{ click: GRIP },
	{ wait: MENU },
	{ hover: TURN_INTO },
	{ wait: SUB },
];

export default {
	id: "form-list",
	kind: "scene",
	group: "chrome",
	contract: "block-menu",
	fixture: "selection",
	capture: [orMenu(SUB), orMenu(TOOLTIP)],
	states: {
		image: { actions: listed(IMAGE), ariaOnly: true },
		"carousel-disabled-image": {
			actions: [{ scroll: ABOVE_CAROUSEL }, ...listed(CAROUSEL)],
		},
		"reason-tooltip": {
			actions: [
				{ scroll: ABOVE_CAROUSEL },
				...listed(CAROUSEL),
				{ focus: `${SUB} [role=menuitemradio]:has-text('Regular image')` },
				{ tick: 50 },
				{ wait: TOOLTIP },
			],
		},
	},
} satisfies Story;
