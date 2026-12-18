import type { Contract } from "../../helpers/contract-types";
import { addLink, ITEM_VIEW, openPicture, SECOND } from "./page";
import {
	clearWritesBack,
	linesAndMoveOn,
	linkDrawnLikeThePage,
	menuFocusesField,
	oneSessionOneUndo,
} from "./steps";
import { existingLoads } from "./steps-existing";
import { picturesDrawnLikeThePage } from "./steps-inline";

const SHELL =
	"Esc and outside clicks in the settings sheet are the gallery contract's";
const STEPS = "a named step below checks it with real keys and bytes";

export const spec: Contract = {
	component: "gallery-item-caption",
	owner: "H",
	fixture: "gallery",
	surface: ITEM_VIEW,
	open: { mouse: (page) => openPicture(page) },
	widths: [720, 1280],
	actions: [
		{
			name: "Caption with a link",
			run: addLink,
			bytes: "gallery-item-caption.link.mdx",
			range: [SECOND],
			blur: true,
		},
	],
	na: {
		C2: `⌘/ → Add caption is the keyboard route; ${STEPS}`,
		C3: "the field has no chord of its own; ↵ and ⌘↵ are pressed in the steps",
		C4: `a click opens the sheet where the shell puts focus; Add caption focuses the field, ${STEPS}`,
		C5: "one field; Tab order is the inspector's",
		C6: SHELL,
		C7: SHELL,
		C8: "the field is disabled only for a caption written as code, covered by unit tests",
		C13: "one picture per route; there is no menu target to go stale",
		C14: "edits are bytes on disk (C9); the field is not persisted",
	},
	steps: {
		"a caption with a link is drawn over the picture as on the page (bytes)":
			linkDrawnLikeThePage,
		"↵ adds a line and ⌘↵ moves on; the line is a hard break in the grid and on the page (bytes)":
			linesAndMoveOn,
		"clearing the field writes <Image … /> back byte for byte": clearWritesBack,
		"one edit session, cleared and retyped, is one ⌘Z; ⇧⌘Z brings it back (bytes)":
			oneSessionOneUndo,
		"⌘/ → Add caption opens the settings with the Caption field focused, and no caret enters the grid (bytes)":
			menuFocusesField,
		"an existing caption loads with its Markdown; unchanged writes nothing, an edit keeps the wrap (bytes)":
			existingLoads,
		"an inline picture and an emoji in a caption are 24 px tall and inline, in the boxes the page draws; the field keeps it as code":
			picturesDrawnLikeThePage,
	},
};
