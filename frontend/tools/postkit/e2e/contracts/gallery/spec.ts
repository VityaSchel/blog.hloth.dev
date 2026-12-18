import type { Contract } from "../../helpers/contract-types";
import { openSettings, PANEL } from "./page";
import {
	arrowsStepAndStop,
	dragInGrid,
	escapeLadder,
	moveWithChords,
	removeBlock,
	removeItem,
	removeLast,
	typeAfter,
} from "./steps-grid";
import {
	gridStaysTheSite,
	itemsLieOverTheirCells,
	nothingLandsInside,
} from "./steps-guard";
import {
	addOpensMultiplePicker,
	editCaption,
	gridKeys,
	itemButtonsNameTheGallery,
	itemView,
	peekThenSheet,
	ROW_ACTIONS,
	rowsShowTheirPictures,
	sheetGeometry,
} from "./steps-panel";
import { fastClicksOnItem } from "./steps-clicks";
import { itemBlur } from "./steps-blur";
import { switchBothWays, switchByKeyboard } from "./steps-display";
import {
	cancelInsertsNothing,
	dropAdds,
	insertOne,
	insertSeveral,
	noCap,
	slashFindsGallery,
} from "./steps-upload";

import { albumItemSteps } from "../album-items/steps";

const STEPS = "a named step below runs this check with real keys and bytes";
const items = albumItemSteps("gallery");

export const spec: Contract = {
	component: "gallery",
	owner: "H",
	fixture: "gallery",
	surface: PANEL,
	scopes: ["carousel-item", "carousel-list"],
	open: { mouse: (page) => openSettings(page) },
	widths: [720, 1280],
	actions: ROW_ACTIONS,
	na: {
		C2: `↵ on the selected gallery opens the sheet; ${STEPS}`,
		C3: "every carousel-item and carousel-list chord is pressed through keys.ts in the steps",
		C4: `focus lands in the panel on open; ${STEPS}`,
		C5: "the items grid's roving focus is the carousel contract's; gridKeys covers the gallery's own rows",
		C6: `Esc from an item selects the gallery and the next Esc returns the caret; ${STEPS}`,
		C7: "the sheet's outside click is the inspector-shell contract's (lane P)",
		C8: "Move up on the first row is disabled; gridKeys checks it",
		C13: "every route opens the same sheet; there is no menu target to go stale",
		C14: "edits are bytes on disk (C9); the sheet is not persisted",
	},
	steps: {
		"nothing editor-made is drawn in or on the grid at rest or on hover":
			gridStaysTheSite,
		"each item lies over its own cell at 720 and 1280": itemsLieOverTheirCells,
		"no click, arrow or insert lands inside an item": nothingLandsInside,
		"one click shows the 40-px bar, ↵ opens the sheet titled Gallery · 3 items":
			peekThenSheet,
		"fast clicks on a low item open its sheet and change nothing in it":
			fastClicksOnItem,
		"the Gallery row takes several files and makes one gallery (bytes, ⌘Z, ⇧⌘Z)":
			insertSeveral,
		"the Gallery row makes a gallery from a single file too": insertOne,
		"closing the picker without a file inserts nothing": cancelInsertsNothing,
		"gallery, grid, album and photos find Gallery; slides finds Carousel":
			slashFindsGallery,
		"files dropped on the grid append, with cards below it (bytes, ⌘Z, ⇧⌘Z)":
			dropAdds,
		"twelve files dropped on the grid all land; there is no cap": noCap,
		"Add images or videos… opens a multiple picker with ACCEPT.media":
			addOpensMultiplePicker,
		"← and → step between items and stop at the ends; ↓ leaves":
			arrowsStepAndStop,
		"⇧⌘→ and ⇧⌘← move the item (bytes, ⌘Z, ⇧⌘Z)": moveWithChords,
		"dragging an item in the grid shows a line and moves it (bytes, ⌘Z, ⇧⌘Z)":
			dragInGrid,
		"⌫ on an item removes it with no toast; ⌘Z brings it and its file back":
			removeItem,
		"⌫ on the only item removes the gallery; one ⌘Z restores it": removeLast,
		"⌫ on the selected gallery removes it; one ⌘Z restores it and its files":
			removeBlock,
		"Esc selects the gallery; the second Esc returns the caret": escapeLadder,
		"a printable key on the selected gallery types a paragraph after it":
			typeAfter,
		"items grid: ⌘/ menu with Move up disabled, ⇧⌘↓ (bytes, ⌘Z, ⇧⌘Z)": gridKeys,
		"each row shows its own picture": rowsShowTheirPictures,
		"item view: alt text (bytes, ⌘Z, ⇧⌘Z), Esc to the list, Esc closes":
			itemView,
		"the item view's buttons name the gallery; Move out puts it after the grid":
			itemButtonsNameTheGallery,
		"item view: Blur until clicked blurs the item at rest only (bytes, ⌘Z, ⇧⌘Z)":
			itemBlur,
		"the caption field writes the caption (bytes, ⌘Z, ⇧⌘Z)": editCaption,
		"Display as switches Gallery and Carousel both ways (bytes, ⌘Z, ⇧⌘Z)":
			switchBothWays,
		"Display as works from the keyboard and keeps focus on the switch":
			switchByKeyboard,
		"the settings pass the invariants at 720 (sheet) and 1280 (side panel)":
			sheetGeometry,
		"items: one dragged between paragraphs becomes a one-item gallery there (bytes, ⌘Z, ⇧⌘Z)":
			items.oneOut,
		"items: ⇧-click and ⌘-click pick several; dragged out they keep their order (bytes, ⌘Z, ⇧⌘Z)":
			items.severalOut,
		"items: ⇧→, ⇧←, ⌘-click and ⇧-click keep the newly picked item in view with the least scroll, at 720 and 1280":
			items.inView,
		"items: ⇧→, ⇧← and ⌘A pick by keyboard, Esc selects the gallery, ⌫ removes the picked ones (bytes, ⌘Z, ⇧⌘Z)":
			items.keys,
		"items: one dragged onto the carousel moves in at the line (bytes, ⌘Z, ⇧⌘Z)":
			items.intoOther,
		"items: every item dragged out removes the emptied gallery (bytes, ⌘Z, ⇧⌘Z)":
			items.allOut,
		"Turn into → Gallery wraps two standalone images into one album (bytes, ⌘Z, ⇧⌘Z)":
			items.turnInto,
		"Turn into keeps Carousel and Gallery disabled with a reason when a paragraph is picked too":
			items.turnIntoDisabled,
	},
};
