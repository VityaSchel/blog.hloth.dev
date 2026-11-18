import { contract } from "./run";
import { LAST, SLASH } from "./slash/page";
import {
	activeDescendant,
	confidentOnly,
	eraseBack,
	eraseSlash,
	escapeThenType,
	leftAndRight,
	missesClose,
} from "./slash/steps";
import {
	pathSentence,
	undoRedo,
	wrapAround,
	wrapGap,
} from "./slash/steps-text";
import {
	emptyFooter,
	footerDescription,
	missedPathStaysClosed,
} from "./slash/steps-footer";

const noop = async () => undefined;

export default contract({
	component: "slash",
	owner: "C",
	fixture: "blocks",
	surface: SLASH,
	open: { keyboard: { caret: LAST, keys: ["Enter", "/", "t", "a"] } },
	focusOnOpen: { selector: ".postkit-content[contenteditable='true']" },
	movement: "pass-through",
	escapeReturnsTo: "editor",
	actions: [
		{
			name: "↵ on a confident match inserts a Table",
			prepare: noop,
			chord: "Enter",
			bytes: "slash.table.mdx",
			range: [LAST],
		},
	],
	widths: [720, 1280],
	persist: { action: "↵ on a confident match inserts a Table" },
	na: {
		C1: "the slash palette opens only from typed text; the insert-palette contract carries the mouse routes",
		C3: "the palette shows footer key hints (↑↓ ↵ Esc) and the rows' text-style chords as a reference; ↵ is pressed in C9 and C10, Esc in C6 and the steps, ↑↓ in C5; the row chords act in text, not in the palette",
		C8: "the palette has no disabled rows",
		C13: "one route opens it (typing /); its target is the paragraph being typed, checked by the steps that insert",
	},
	steps: {
		"erase back to / brings the full list back": eraseBack,
		"erasing the / closes it and / again opens it": eraseSlash,
		"← past the slash closes it and → reopens it": leftAndRight,
		"/usr/bin in a sentence plus ↵ gives a new line, not a block": pathSentence,
		"/ typed at a wrap point keeps 16 px from the window edge": wrapGap,
		"Esc closes it, typing continues, ⌫ in the query reopens it":
			escapeThenType,
		"↵ inserts only on a confident match": confidentOnly,
		"↓ sets aria-activedescendant on the editor": activeDescendant,
		"two misses stay open, the third closes, erasing reopens": missesClose,
		"⌘Z closes a typed /, ⇧⌘Z restores it closed, typing reopens": undoRedo,
		"↑ and ↓ wrap over the filtered list and ↵ inserts": wrapAround,
		"the footer shows the highlighted row's description in full":
			footerDescription,
		"with no rows the footer offers only Esc": emptyFooter,
		"arrowing back into a path that closed on misses keeps it closed":
			missedPathStaysClosed,
	},
});
