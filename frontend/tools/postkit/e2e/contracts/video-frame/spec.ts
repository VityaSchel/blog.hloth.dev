import type { Contract } from "../../helpers/contract-types";
import { PICKER } from "./page";
import { sdrFrame } from "./steps";
import { carouselFrame, pqFrame } from "./steps-more";

const UPLOAD = "the steps upload counting clips through /video first";

export const spec: Contract = {
	component: "video-frame",
	owner: "M",
	fixture: "real-post",
	surface: PICKER,
	open: {},
	firefoxPrefs: { "gfx.color_management.mode": 2 },
	na: {
		C1: `${UPLOAD}; each step clicks Choose frame… in the Poster row`,
		C2: `${UPLOAD}; the picker has no chord of its own, and Choose frame… is a Tab stop in the Poster row`,
		C3: "the steps press every key the picker shows: ← → ⇧→ Home End Space ⌘↵ Esc",
		C4: "each step expects focus on the Frame slider when the picker opens",
		C5: "the steps read the frame after each key, in the readout and in the decoded picture",
		C6: "the carousel step presses Esc: the picker closes, the panel stays, focus is back on Choose frame… and the disk is unchanged",
		C7: "the picker is modal; Cancel and Esc are its ways out",
		C8: "Use this frame waits for the video, which the steps wait for too",
		C9: "each step compares the disk with its expected file, names normalized to the clip, and decodes the new poster's frame",
		C10: "the SDR and carousel steps press ⌘Z and ⇧⌘Z and compare the disk and both poster files byte for byte",
		C11: "the upload-image contract collects console errors for uploads",
		C12: "the video and its controls are the before and after shots' (720 and 1280)",
		C13: "one picker per step; the PQ step reopens it at the chosen frame",
		C14: "the chosen frame is a poster file and an import on disk (C9)",
	},
	steps: {
		"an SDR clip: Choose frame… opens at frame 1; End, Home, → → →, ⇧→ and ← show exactly those frames; ⌘↵ writes a poster of frame 13 with one import swapped, the editor shows it, and ⌘Z and ⇧⌘Z swap the poster files back byte for byte":
			sdrFrame,
		"a PQ clip: frame 6 chosen with the mouse becomes a gain-map poster of frame 6, the editor shows it, and the picker reopens at frame 6 (Esc keeps the disk)":
			pqFrame,
		"a carousel item's settings have the Poster row with Choose frame…; Space plays and pauses, Esc closes only the picker; End and ⌘↵ swap that item's poster (bytes, ⌘Z, ⇧⌘Z)":
			carouselFrame,
	},
};
