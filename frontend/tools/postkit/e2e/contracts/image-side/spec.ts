import type { Contract } from "../../helpers/contract-types";
import { openImageSettings } from "../image-blur/page";
import { choice, IMAGE_RANGE, PANEL } from "./page";
import {
	albumDrops,
	captionBeside,
	forceAltStacks,
	gripMoves,
	positionRoundTrip,
	rotationWrites,
} from "./steps";

const SHELL =
	"the image settings sheet itself is the inspector-shell contract's (lane P)";

export const spec: Contract = {
	component: "image-side",
	owner: "C",
	fixture: "real-post",
	surface: PANEL,
	open: { mouse: openImageSettings },
	actions: [
		{
			name: "Right side",
			run: (page) => choice(page, "Right side").click(),
			bytes: "image-side.right.mdx",
			range: [IMAGE_RANGE],
		},
	],
	na: {
		C2: `↵ on the selected image opens the same sheet; ${SHELL}`,
		C3: "Position and Rotation have no chord; the steps click and type",
		C4: SHELL,
		C5: SHELL,
		C6: SHELL,
		C7: SHELL,
		C8: "Position shows only on a standalone image and is never disabled",
		C12: SHELL,
		C13: "one route opens the sheet; there is no menu target to go stale",
		C14: "edits are bytes on disk (C9); the sheet is not persisted",
	},
	steps: {
		"Position goes right, left and back into the text; each ⌘Z gives the bytes back":
			positionRoundTrip,
		"Rotation shows beside the text and writes rotate only away from the default (bytes, ⌘Z)":
			rotationWrites,
		"the grip sits on the side image's corner and Add caption puts the caption under it (bytes, ⌘Z)":
			captionBeside,
		"the side image moves by its grip and keeps floating (bytes, ⌘Z)":
			gripMoves,
		"Show alt as caption stacks the alt under the side image, keeping its line breaks (bytes, ⌘Z)":
			forceAltStacks,
		"Display as Carousel drops the side placement; ⌘Z puts it back (bytes)":
			albumDrops,
	},
};
