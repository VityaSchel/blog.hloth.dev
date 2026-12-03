import type { Contract } from "../../helpers/contract-types";
import { PANEL } from "./page";
import {
	captionTyped,
	inlineEdited,
	layoutEdited,
	captionOffLines,
} from "./steps";

const VARIANT =
	"the real post holds no captioned picture, so every step writes its own copy with three pictures first";
const SHELL =
	"the image settings sheet itself is the inspector-shell contract's (lane P)";

export const spec: Contract = {
	component: "alt-lines",
	owner: "C",
	fixture: "real-post",
	surface: PANEL,
	open: {},
	na: {
		C1: `${VARIANT}; each step opens the picture's settings by a click`,
		C2: `↵ on the selected picture opens the same sheet; ${SHELL}`,
		C3: "the field has no chord of its own; ↵, Tab and ⌘Z are the steps below",
		C4: SHELL,
		C5: SHELL,
		C6: SHELL,
		C7: SHELL,
		C8: "the field is never disabled for a plain string alt",
		C9: `${VARIANT}; each step compares the disk with its expected file`,
		C10: `${VARIANT}; each step presses ⌘Z and compares the disk`,
		C11: "the caption step collects console and page errors from load to ⌘Z",
		C12: SHELL,
		C13: "one picture per step, opened once",
		C14: "edits are bytes on disk (C9); the sheet is not persisted",
	},
	steps: {
		"Show alt as caption on, then ↵ types two lines: bytes, the visible caption, ⌘Z":
			captionTyped,
		'an existing alt={"…\\n…"} shows its lines; a new line keeps its form (bytes, ⌘Z)':
			inlineEdited,
		"the author's multi-line alt={ layout keeps its tabs when a line is added (bytes, ⌘Z)":
			layoutEdited,
		"with Show alt as caption off, ↵ adds a line, a pasted line break is kept and ⌘↵ moves on (bytes, ⌘Z)":
			captionOffLines,
	},
};
