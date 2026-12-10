import type { Contract } from "../../helpers/contract-types";
import { galleryPicture, standaloneRoundTrip } from "./steps";

const SWITCH =
	"the row is a SwitchField like Blur until clicked; the field-switch goldens own its looks";
const STEPS = "each step clicks the switch and compares the disk";

export const spec: Contract = {
	component: "image-original",
	owner: "M",
	fixture: "real-post",
	surface: "[data-postkit-inspector]",
	open: {},
	firefoxPrefs: { "gfx.color_management.mode": 2 },
	na: {
		C1: `the Image settings sheet opens by mouse in the steps; ${SWITCH}`,
		C2: `↵ on the selected image opens the same sheet (image-side and image-blur contracts); ${STEPS}`,
		C3: "the switch has no chord of its own",
		C4: `${SWITCH} (C4)`,
		C5: `${SWITCH} (C5)`,
		C6: "the inspector-shell contract owns Esc",
		C7: "the inspector-shell contract owns outside clicks",
		C8: "the switch is disabled only without a stored upload, where Choose file… shows; covered by unit tests",
		C9: `${STEPS} with its expected file`,
		C10: "each step turns it off, then presses ⌘Z and compares the disk and the post folder",
		C11: "the steps fail on a refused copy; console errors are the upload contracts'",
		C12: `${SWITCH} (C12)`,
		C13: "one route per picture; there is no menu target to go stale",
		C14: "the original is bytes on disk (C9) and a file next to the post",
	},
	steps: {
		"Open original on click ships the standalone image's upload without metadata, with its pixels and gain map, linked and served byte for byte; off trashes it, ⌘Z brings it back (bytes)":
			standaloneRoundTrip,
		"a gallery picture's HEIC original ships the same way and is linked as image/heic on the page (bytes)":
			galleryPicture,
	},
};
