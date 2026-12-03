import type { Contract } from "../../helpers/contract-types";
import { BLOCK_MENU } from "./page";
import {
	albumSwitches,
	imageAsBefore,
	keyboardUnwraps,
	menuWrapsInGallery,
	settingsWrapInCarousel,
	severalKeepReasons,
} from "./steps";

const VARIANT =
	"the real post holds no video, so every step writes its own copy with videos first";
const MENU_OWN = "the Block actions menu itself is the block-menu contract's";

export const spec: Contract = {
	component: "video-forms",
	owner: "C",
	fixture: "real-post",
	surface: BLOCK_MENU,
	open: {},
	na: {
		C1: `${VARIANT}; the steps open Block actions from the grip`,
		C2: `${VARIANT}; the steps open it with Esc, ↓ and ⌘/`,
		C3: `the forms have no chord of their own; ${MENU_OWN} (C3)`,
		C4: `${MENU_OWN} (C4)`,
		C5: `${MENU_OWN} (C5)`,
		C6: `${MENU_OWN} (C6)`,
		C7: `${MENU_OWN} (C7)`,
		C8: `${VARIANT}; the reasons step checks each disabled row`,
		C9: `${VARIANT}; each step compares the disk with its expected file`,
		C10: `${VARIANT}; each step presses ⌘Z and compares the disk`,
		C11: "the Gallery step collects console and page errors from load to ⇧⌘Z",
		C12: `${MENU_OWN} (C12)`,
		C13: "one target per step, opened once",
		C14: "edits are bytes on disk; the menu is not persisted",
	},
	steps: {
		"Turn into on a video offers Regular video, Carousel and Gallery; Gallery wraps it (bytes, ⌘Z, ⇧⌘Z)":
			menuWrapsInGallery,
		"the video's settings offer the same in Display as; Carousel wraps it (bytes, ⌘Z)":
			settingsWrapInCarousel,
		"Esc, ↓ and ⌘/ on a one-video gallery offer Regular video, which unwraps it (bytes, ⌘Z)":
			keyboardUnwraps,
		"Display as on a one-video gallery switches Carousel and Gallery (bytes, ⌘Z)":
			albumSwitches,
		"a mixed album and a two-video album say why they stay albums, and write nothing":
			severalKeepReasons,
		"a standalone image still offers the four image forms": imageAsBefore,
	},
};
