import type { Contract } from "../../helpers/contract-types";
import { pqUpload, sdrUpload } from "./steps";
import { captionPictures } from "./steps-caption";
import { hevcRowLeavesNoOrphans } from "./steps-variant";

const UPLOAD = "the steps upload real clips through /video";
const PALETTE =
	"the /video row itself is the insert-palette and slash contracts'";
const FIELD =
	"the Poster row is an asset field like Source; the asset-field goldens own its looks";

export const spec: Contract = {
	component: "video-poster",
	owner: "M",
	fixture: "real-post",
	surface: "[data-postkit-inspector]",
	open: {},
	firefoxPrefs: { "gfx.color_management.mode": 2 },
	na: {
		C1: `${UPLOAD}; ${PALETTE} (C1)`,
		C2: `${UPLOAD}; ${PALETTE} (C2)`,
		C3: "a poster has no shortcut of its own",
		C4: `${FIELD} (C4)`,
		C5: `${FIELD} (C5)`,
		C6: `${FIELD} (C6)`,
		C7: `${FIELD} (C7)`,
		C8: "nothing about a poster is disabled",
		C9: "each step compares the disk with its expected file, names normalized to the clip",
		C10: "the SDR step presses ⌘Z and compares the disk and the post folder",
		C11: "the upload-image contract collects console errors for uploads",
		C12: `${FIELD} (C12)`,
		C13: "one upload per step; the poster has no second route",
		C14: "the poster is bytes on disk (C9)",
	},
	steps: {
		"an SDR clip through /video lands with poster={…} in the i-am-21 form, shows the decoded poster, lists it in Video settings, and one ⌘Z removes all three imports (bytes)":
			sdrUpload,
		"a PQ clip through /video lands the same way with a gain-map poster that Firefox shows as its base (bytes)":
			pqUpload,
		"an emoji or an inline picture in a video caption never becomes a thumbnail: Source, Safari HEVC and Poster each name their own file beside the poster":
			captionPictures,
		"a clip uploaded into the Safari HEVC row imports its -hvc1.mp4 only; its unused WebM and poster and the replaced HEVC leave the post folder, and ⌘Z and ⇧⌘Z swap the two HEVC files":
			hevcRowLeavesNoOrphans,
	},
};
