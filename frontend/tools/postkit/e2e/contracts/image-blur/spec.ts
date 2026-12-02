import type { Contract } from "../../helpers/contract-types";
import { BLUR, IMAGE_RANGE, openImageSettings, PANEL } from "./page";
import { clickSelectsSharp, switchByKeyboard } from "./steps";

const SHELL =
	"the image settings sheet itself is the inspector-shell contract's (lane P)";

export const spec: Contract = {
	component: "image-blur",
	owner: "C",
	fixture: "real-post",
	surface: PANEL,
	open: { mouse: openImageSettings },
	actions: [
		{
			name: BLUR,
			run: (_page, surface) =>
				surface.getByRole("switch", { name: BLUR }).click(),
			bytes: "image-blur.standalone.mdx",
			range: [IMAGE_RANGE],
		},
	],
	na: {
		C2: `↵ on the selected image opens the same sheet; ${SHELL}`,
		C3: "the switch has no chord; Space and a click are the steps below",
		C4: SHELL,
		C5: SHELL,
		C6: SHELL,
		C7: SHELL,
		C8: "the switch is never disabled",
		C12: SHELL,
		C13: "one route opens the sheet; there is no menu target to go stale",
		C14: "edits are bytes on disk (C9); the sheet is not persisted",
	},
	steps: {
		"the switch is named and described, and Space toggles it (bytes, ⌘Z, ⇧⌘Z)":
			switchByKeyboard,
		"a blurred image rests blurred, and a click selects it sharp without opening it":
			clickSelectsSharp,
	},
};
