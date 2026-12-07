import { contract } from "./run";
import { keys, LAST, MENU, pasteStep, YOUTUBE } from "./paste-url/page";
import {
	anchoredUnderLink,
	clickKeepsLink,
	enterIsNewLine,
	headingHasNoMenu,
	typingKeepsLink,
} from "./paste-url/steps";
import {
	exampleCard,
	fetchedSpotify,
	sentenceBlockBelow,
	undoRedo,
	unfetchedPreviews,
} from "./paste-url/steps-blocks";
import { captionEmbed } from "./paste-url/steps-caption";
import {
	closesQuietly,
	insideLinkIsText,
	undoWithMenuOpen,
	xPostsOnly,
} from "./paste-url/steps-guards";

export default contract({
	component: "paste-url",
	owner: "C",
	fixture: "blocks",
	surface: MENU,
	open: { keyboard: { caret: LAST, keys: ["Enter", pasteStep(YOUTUBE)] } },
	focusOnOpen: { selector: ".postkit-content[contenteditable='true']" },
	movement: "pass-through",
	escapeReturnsTo: "editor",
	actions: [
		{
			name: "Esc keeps the pasted link",
			run: (page) => keys(page, "Escape"),
			bytes: "paste-url.link.mdx",
			range: [LAST],
		},
		{
			name: "↓ ↓ ↵ embeds the YouTube URL in place of the paragraph",
			run: (page) => keys(page, "ArrowDown", "ArrowDown", "Enter"),
			bytes: "paste-url.embed.mdx",
			range: [LAST],
			undo: false,
		},
		{
			name: "a click on Rich link writes a RichLink",
			item: "Rich link",
			role: "option",
			bytes: "paste-url.card.mdx",
			range: [LAST],
			undo: false,
		},
	],
	widths: [720, 1280],
	na: {
		C1: "the menu opens only from a paste; the keyboard route (C2) is ⌘V, sent as a paste event because headless Firefox's ⌘V would read the author's real clipboard",
		C3: "the footer shows key hints (↓, ↑↓, ↵, Esc) as the slash palette does; Esc is pressed in C6 and C9, ↑↓ in C5 and the steps, ↵ in C9 and the steps",
		C8: "the menu has no disabled rows: Embed is left out, not disabled, when the site cannot embed the URL (step 'a non-embeddable URL…')",
		C13: "one route opens it (a paste); its target is the link just pasted, checked by the step 'the menu sits at the pasted link…'",
		C14: "the menu keeps no state; what it writes is bytes, checked by C9 and the steps",
	},
	steps: {
		"typing on closes the menu and keeps the link": typingKeepsLink,
		"↵ with nothing highlighted starts a new line": enterIsNewLine,
		"a click in the text closes the menu and keeps the link": clickKeepsLink,
		"a paste in a heading is a link and opens no menu": headingHasNoMenu,
		"the menu sits at the pasted link, below it or flipped above, at 720 and 1280":
			anchoredUnderLink,
		"a non-embeddable URL offers Link and Rich link only": exampleCard,
		"⌘Z after Embed returns the link, a second ⌘Z the fixture, ⇧⌘Z twice the Embed":
			undoRedo,
		"in a sentence the Embed goes below the paragraph": sentenceBlockBelow,
		"an unfetched preview renders as a draft with the fetch failure and Retry":
			unfetchedPreviews,
		"a fetched Spotify preview renders with no hint": fetchedSpotify,
		"a paste inside a link is an ordinary paste with no menu": insideLinkIsText,
		"Esc and ↵ at rest close the menu with no unhandled rejection":
			closesQuietly,
		"an X profile offers Link and Rich link, an X post adds Embed": xPostsOnly,
		"⌘Z with the menu open undoes the whole paste and closes the menu":
			undoWithMenuOpen,
		"Add caption on the Embed writes children under the player (edit, delete, ⌘Z, ⇧⌘Z)":
			captionEmbed,
	},
});
