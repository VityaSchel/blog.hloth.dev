import { contract } from "./run";
import { PANEL } from "./inline-image/page";
import {
	altEdited,
	backspaceDeletes,
	rendersAtTextSize,
	selectsAndOpens,
	typesAfter,
} from "./inline-image/steps";
import {
	insertedFromSlash,
	realReplace,
	replacedByUpload,
} from "./inline-image/steps-upload";

const VARIANT =
	"the real post holds no Markdown image, so every step writes its own copy with the draft's line after the Emoji paragraph";
const SHELL =
	"the settings sheet itself is the inspector-shell contract's (lane P)";

export default contract({
	component: "inline-image",
	owner: "C",
	fixture: "real-post",
	surface: PANEL,
	open: {},
	na: {
		C1: `${VARIANT}; the steps open its settings by a click`,
		C2: `${VARIANT}; a step selects it with → and opens its settings with ↵`,
		C3: "the settings show no chord of their own; ⌫, ↵ and ⌘Z are the steps below",
		C4: SHELL,
		C5: SHELL,
		C6: SHELL,
		C7: SHELL,
		C8: "Source and Alt text are never disabled",
		C9: `${VARIANT}; each step compares the disk with its expected file`,
		C10: `${VARIANT}; each step presses ⌘Z once and compares the disk`,
		C11: "the render step collects console and page errors from load to the drawn picture",
		C12: SHELL,
		C13: "one picture per step, opened once",
		C14: "edits are bytes on disk (C9); the sheet is not persisted",
	},
	steps: {
		"it renders as the page draws it: the real picture, 24 px tall, in its line like the Emoji":
			rendersAtTextSize,
		"a click or → selects it, ↵ opens Inline image settings with Source and Alt text":
			selectsAndOpens,
		"Alt text changes only the alt (bytes, ⌘Z)": altEdited,
		"Replace uploads through the asset field and changes only the URL (bytes, ⌘Z)":
			replacedByUpload,
		"a real PNG replaced is re-encoded to AVIF next to the post (bytes, file, ⌘Z)":
			realReplace,
		"Inline image from the slash palette inserts at the caret, selected (bytes, ⌘Z)":
			insertedFromSlash,
		"⌫ after it, or on it selected, deletes it like an inline atom (bytes, ⌘Z)":
			backspaceDeletes,
		"typing with it selected writes after it (bytes, ⌘Z)": typesAfter,
	},
});
