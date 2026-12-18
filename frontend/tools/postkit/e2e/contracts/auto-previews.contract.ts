import { contract } from "./run";
import { STATUS } from "./auto-previews/page";
import {
	changedUrl,
	existingKept,
	pastedCard,
	pastedEmbed,
	paletteEmbed,
	sourceEmbed,
} from "./auto-previews/steps-fetch";
import {
	failedRetry,
	offlineSaves,
	redoBringsBack,
	sameUrlOnce,
	undoBringsBack,
} from "./auto-previews/steps-state";

const STEPS_ONLY =
	"the preview status is a line inside the block, not a popup; every route that adds or changes a URL is a step below";

export default contract({
	component: "auto-previews",
	owner: "C",
	fixture: "blocks",
	surface: STATUS,
	open: {},
	na: {
		C1: STEPS_ONLY,
		C2: STEPS_ONLY,
		C3: "the line has no shortcuts; Retry is a button reached by Tab or a click (step 'a failed fetch…')",
		C4: "nothing takes focus: the caret stays where the paste or the undo left it",
		C5: "the line has one control (Retry or Fetch preview) and no list to move in",
		C6: "Esc does not hide the line; it disappears when the preview lands",
		C7: "a click elsewhere does not hide the line; it disappears when the preview lands",
		C8: "the line has no disabled controls",
		C9: "the steps check the bytes of every route against expected/auto-previews.*.mdx; a fetch never writes the post",
		C10: "undo is a route that brings an Embed back (steps '⌘Z…' and '⇧⌘Z…')",
		C11: "the paste, offline and saving steps collect console and page errors",
		C12: "the line sits inside the block's own box; the visual rule's shots cover 720 and 1280",
		C13: "one trigger per route, each a step",
		C14: "previews persist as files in previews/, checked by every fetching step",
	},
	steps: {
		"a pasted YouTube Embed shows Fetching preview…, then its fetched title":
			pastedEmbed,
		"a pasted Rich link fetches its title, site and image": pastedCard,
		"an Embed from the palette fetches once its URL is applied": paletteEmbed,
		"a URL changed in settings fetches the new preview": changedUrl,
		"a raw block edited into an Embed in Edit source fetches its preview":
			sourceEmbed,
		"a saved preview is not fetched again": existingKept,
		"a failed fetch shows its cause and Retry; Retry fetches it": failedRetry,
		"⌘Z that brings a deleted Embed back fetches its missing preview":
			undoBringsBack,
		"⇧⌘Z that brings an Embed back fetches its preview": redoBringsBack,
		"saving works offline and while a fetch is slow": offlineSaves,
		"two Embeds of one URL fetch it once": sameUrlOnce,
	},
});
