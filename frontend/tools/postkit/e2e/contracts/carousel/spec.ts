import type { Contract } from "../../helpers/contract-types";
import { openSettings, PANEL } from "./page";
import { dragAutoscrolls, ROW_ACTIONS } from "./steps-rows";
import {
	arrowsStepAndStop,
	escapeLadder,
	moveWithChords,
	multiDropOffersSplit,
	noCap,
	removeAndRestore,
	stripStaysTheSite,
	typeAfterCarousel,
} from "./steps-strip";
import {
	addOpensMultiplePicker,
	dragShowsDropLine,
	gridKeys,
	itemView,
	moveOut,
	peekThenSheet,
	slowAltIsOneStep,
} from "./steps-panel";
import { sheetGeometry } from "./steps-geometry";
import { editCaption, switchKeepsCaption } from "./steps-caption";
import { fastClicksOnItem, stripClickAfterEscape } from "./steps-click";

import { albumItemSteps } from "../album-items/steps";

const STEPS = "a named step below runs this check with real keys and bytes";
const items = albumItemSteps("carousel");

export const spec: Contract = {
	component: "carousel",
	owner: "H",
	fixture: "carousel",
	surface: PANEL,
	scopes: ["carousel-item", "carousel-list"],
	open: { mouse: (page) => openSettings(page) },
	widths: [720, 1280],
	actions: ROW_ACTIONS,
	na: {
		C2: `↵ on the selected carousel opens the sheet; ${STEPS}`,
		C3: `every carousel-item and carousel-list chord is pressed through keys.ts in the steps`,
		C4: `focus lands on the first row on open; ${STEPS} (gridKeys)`,
		C5: `the items grid's roving focus; ${STEPS} (gridKeys)`,
		C6: `Esc from an item selects the carousel and the next Esc returns the caret; ${STEPS}`,
		C7: "the sheet's outside click is the inspector-shell contract's (lane P)",
		C8: "Move up on the first row is disabled; gridKeys checks it",
		C13: "every route opens the same sheet; there is no menu target to go stale",
		C14: "edits are bytes on disk (C9); the sheet is not persisted",
	},
	steps: {
		"D5: nothing editor-made sits inside .carousel-items at rest, on hover or selected":
			stripStaysTheSite,
		"one click shows the 40-px bar, ↵ opens the sheet titled Carousel · 2 items without reflow":
			peekThenSheet,
		"after Esc and a click back in the text, one strip click shows the bar and ↵ opens the sheet":
			stripClickAfterEscape,
		"fast clicks on a low item open its sheet and change nothing in it":
			fastClicksOnItem,
		"Add images or videos… opens a multiple picker with ACCEPT.media":
			addOpensMultiplePicker,
		"← and → step between items and stop at the ends; ↓ leaves":
			arrowsStepAndStop,
		"⇧⌘→ and ⇧⌘← move the item (bytes), one ⌘Z restores": moveWithChords,
		"⌫ removes with no toast; the last item takes the carousel; ⌘Z restores both":
			removeAndRestore,
		"Esc selects the carousel; the second Esc returns the caret": escapeLadder,
		"a printable key on the selected carousel types a paragraph after it":
			typeAfterCarousel,
		"items grid: one Tab stop, ↑/↓, ⌘/ menu with Move up disabled, ⇧⌘↓ and ⌫ (bytes)":
			gridKeys,
		"dragging a row's grip shows the 2-px drop line at the gap":
			dragShowsDropLine,
		"item view: ⌥⌘↓/⌥⌘↑ keep focus in Alt, ⌘↵ goes to the next Alt, Esc to the list, Esc closes":
			itemView,
		"alt typed at 350 ms a key, then Esc, is one ⌘Z (K10)": slowAltIsOneStep,
		"Move out of carousel puts the item after the strip (bytes)": moveOut,
		"the settings list and item view pass the invariants at 720 (sheet) and 1280 (side panel)":
			sheetGeometry,
		"a three-file drop makes one carousel with Split in the peek bar for about 8 s":
			multiDropOffersSplit,
		"twelve files dropped on the strip all land; there is no cap": noCap,
		"a row dragged to the bottom of the scrolled list autoscrolls and lands last":
			dragAutoscrolls,
		"the caption field writes a Markdown caption shown under the strip (bytes, ⌘Z, ⇧⌘Z)":
			editCaption,
		"Display as switches to Gallery and back keeping the caption (bytes, ⌘Z, ⇧⌘Z)":
			switchKeepsCaption,
		"items: one dragged between paragraphs becomes a one-item carousel there (bytes, ⌘Z, ⇧⌘Z)":
			items.oneOut,
		"items: ⇧-click and ⌘-click pick several; dragged out they keep their order (bytes, ⌘Z, ⇧⌘Z)":
			items.severalOut,
		"items: ⇧→, ⇧←, ⌘-click and ⇧-click keep the newly picked item in view with the least scroll, at 720 and 1280":
			items.inView,
		"items: ⇧→, ⇧← and ⌘A pick by keyboard, Esc selects the carousel, ⌫ removes the picked ones (bytes, ⌘Z, ⇧⌘Z)":
			items.keys,
		"items: one dragged onto the gallery moves in at the line (bytes, ⌘Z, ⇧⌘Z)":
			items.intoOther,
		"items: every item dragged out removes the emptied carousel (bytes, ⌘Z, ⇧⌘Z)":
			items.allOut,
		"Turn into → Carousel wraps two standalone images into one album (bytes, ⌘Z, ⇧⌘Z)":
			items.turnInto,
		"Turn into keeps Carousel and Gallery disabled with a reason when a paragraph is picked too":
			items.turnIntoDisabled,
	},
};
