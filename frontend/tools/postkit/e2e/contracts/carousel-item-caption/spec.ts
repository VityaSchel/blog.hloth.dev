import type { Contract } from "../../helpers/contract-types";
import { ADD, FIRST, MENU, openOnPicture } from "./page";
import {
	addAndType,
	emptyKeepsBytes,
	enterLeavesCarousel,
	galleryOpensField,
	hotkeyOffersRow,
	panelAddsCaption,
	standaloneAsBefore,
	undoAndRedo,
} from "./steps";

const MENU_OWN = "the Block actions menu itself is the block-menu contract's";

export const spec: Contract = {
	component: "carousel-item-caption",
	owner: "H",
	fixture: "carousel",
	surface: MENU,
	open: { mouse: openOnPicture },
	widths: [720],
	actions: [
		{
			name: ADD,
			run: addAndType,
			bytes: "carousel-item-caption.typed.mdx",
			range: [FIRST],
		},
	],
	na: {
		C2: "a single carousel picture is picked by a click; ⌘/ on the clicked picture is the step below",
		C3: `Add caption has no chord of its own; ${MENU_OWN} (C3)`,
		C4: `${MENU_OWN} (C4)`,
		C5: `${MENU_OWN} (C5)`,
		C6: `${MENU_OWN} (C6)`,
		C7: `${MENU_OWN} (C7)`,
		C8: "Add caption shows only where it runs; it is never disabled",
		C13: "one target, the clicked picture; the block-menu contract carries the route-order check",
		C14: "edits are bytes on disk (C9); the menu is not persisted",
	},
	steps: {
		"⌘/ on a clicked carousel picture opens Block actions with Add caption":
			hotkeyOffersRow,
		"an empty caption line writes nothing: the file keeps its bytes":
			emptyKeepsBytes,
		"⌘Z after typing restores the bytes and ⇧⌘Z writes the caption again":
			undoAndRedo,
		"↵ at the caption's end opens a paragraph after the carousel (bytes)":
			enterLeavesCarousel,
		"the picture's settings offer Add caption until it has one (bytes)":
			panelAddsCaption,
		"a gallery picture's Add caption opens its Caption field, never a caret in the grid":
			galleryOpensField,
		"a standalone image's Add caption works as before (bytes, ⌘Z)":
			standaloneAsBefore,
	},
};
