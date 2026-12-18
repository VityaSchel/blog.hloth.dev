import type { Contract } from "../../helpers/contract-types";
import { OPENING, openLayout, PANEL, segment } from "./page";
import {
	byKeyboard,
	displayAsDrops,
	multiLine,
	setEachLayout,
	twoPictures,
} from "./steps";
import { onePicture } from "./steps-one";

const SHELL = "the gallery settings sheet itself is the gallery contract's";
const STEPS = "a named step below checks it with real keys and bytes";

export const spec: Contract = {
	component: "gallery-layout",
	owner: "H",
	fixture: "gallery",
	surface: PANEL,
	open: { mouse: (page) => openLayout(page) },
	widths: [720, 1280],
	actions: [
		{
			name: "Featured",
			run: (page) => segment(page, "Featured").click(),
			bytes: "gallery-layout.featured.mdx",
			range: [OPENING],
		},
	],
	na: {
		C2: `↵ on the selected gallery opens the same sheet; ${SHELL}`,
		C3: "Layout has no chord; the steps click and press keys",
		C4: SHELL,
		C5: `arrows move between the segments; ${STEPS}`,
		C6: SHELL,
		C7: SHELL,
		C8: `Columns is disabled with two pictures; ${STEPS}`,
		C13: "one route opens the sheet; there is no menu target to go stale",
		C14: "edits are bytes on disk (C9); the sheet is not persisted",
	},
	steps: {
		"Featured, Columns and Rows redraw the grid as the page does; each ⌘Z gives one step back (bytes)":
			setEachLayout,
		"←/→ move between the segments and ↵ or Space picks one (bytes)":
			byKeyboard,
		"with two pictures Columns is disabled and says why; Featured still writes (bytes, ⌘Z)":
			twoPictures,
		"Display as Carousel drops the layout, back to Gallery is Rows, ⌘Z restores Featured (bytes)":
			displayAsDrops,
		"a multi-line tag keeps its layout line in place; Rows removes it whole (bytes, ⌘Z)":
			multiLine,
		"a one-picture Featured gallery says it shows as rows; Turn into → Regular image unwraps it (bytes, ⌘Z)":
			onePicture,
	},
};
