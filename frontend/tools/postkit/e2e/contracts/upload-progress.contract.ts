import { contract } from "./run";
import { CARD, drop, mocked } from "./upload-progress/page";
import { everyStage, realStop, stallThenFail } from "./upload-progress/steps";
import {
	cancelThroughDelete,
	cancelTooSlow,
	deterministicHasNoRetry,
	reloadSendsDelete,
	serverErrorReadsCause,
} from "./upload-progress/steps-cancel";
import { cancelDuringBytes, noJump } from "./upload-progress/steps-land";
import {
	arrowsAndEscape,
	backspaceCancels,
	failedCardKeys,
	uploadsRegion,
} from "./upload-progress/steps-keys";
import {
	offScreenAdded,
	offScreenFailed,
	offScreenRetriedOnCard,
	offScreenThree,
	onScreenIsSilent,
} from "./upload-progress/steps-toasts";
import {
	cancelAllIsSilent,
	offScreenProgress,
} from "./upload-progress/steps-progress";

export default contract({
	component: "upload-progress",
	owner: "M",
	fixture: "uploads",
	surface: CARD,
	scopes: ["upload-card"],
	open: {
		mouse: async (page) => {
			await mocked(page);
			await drop(page, "IMG_4512 from the long weekend.heic");
		},
	},
	widths: [720, 1280],
	na: {
		C2: "a card appears where a file lands (drop, paste or a picker); no key opens one",
		C3: "the card shows no Kbd; every upload-card key is pressed by registry id in the key steps",
		C4: "the card never takes focus on its own (panels 17); the stage step asserts the editor keeps focus",
		C5: "the card is neither roving nor a trap: ↓/↑ in and Esc/arrows out are the key steps",
		C6: "Esc keeps the card working (it never cancels), so the surface stays; the key step asserts the caret returns",
		C7: "the card is not a popover; an outside click leaves it working",
		C8: "the disabled Cancel while Saving is asserted with its Almost done hint in the stage step",
		C9: "an upload's inserted bytes belong to upload-image; the cancel step asserts the disk is unchanged",
		C10: "a card is a decoration with no history step; the cancel step asserts the document hash is unchanged",
		C11: "the stage step collects console and page errors across every stage and the insert",
		C13: "one card per file, opened only by the file landing; there is no second route",
		C14: "a card isn't saved; the reload step asserts the next load sends DELETE for its job",
	},
	steps: {
		"every stage shows a bar, a label and the elapsed time after 3 s":
			everyStage,
		"no poll answer for 20 s reads stalled, 60 s fails with Retry, and Retry works":
			stallThenFail,
		"a stopped server drops the request: stalled at 20 s, failed with Retry at 60 s, Retry works after the restart":
			realStop,
		"the text typed below a sized card moves at most a caption when the image lands":
			noJump,
		"Cancel during the byte upload aborts the request and writes nothing":
			cancelDuringBytes,
		"Cancel during conversion sends DELETE, shows Canceling…, then goes with no toast and no history step":
			cancelThroughDelete,
		"Canceling… for 10 s becomes the warning card with Dismiss and Details":
			cancelTooSlow,
		"an HTTP 500 shows the error cause, Details holds the raw text, Retry succeeds":
			serverErrorReadsCause,
		"a deterministic failure shows no Retry": deterministicHasNoRetry,
		"after a reload with a working card the next load sends DELETE":
			reloadSendsDelete,
		"↓ from the block above focuses the card; Esc and the arrows return the caret without canceling":
			arrowsAndEscape,
		"⌫ on a working card cancels it, writes nothing and raises no toast":
			backspaceCancels,
		"on a failed card ⌫ removes it and ↵ retries it": failedCardKeys,
		"⌃⌘J reaches the cards as the Uploads region and returns to the text":
			uploadsRegion,
		"a card that lands on screen raises no toast": onScreenIsSilent,
		"a card that lands off screen gives Image added with Show, and Show scrolls to it":
			offScreenAdded,
		"three files that land off screen give Added 3 images": offScreenThree,
		"a card that fails off screen gives its failure row with Show and Details":
			offScreenFailed,
		"a card that fails off screen and is retried on the card leaves no failure toast":
			offScreenRetriedOnCard,
		"three files with a card off screen give Uploading 3 images with Progress, and Show brings the cards back and dismisses it":
			offScreenProgress,
		"Cancel all on the progress toast cancels every card and raises no toast":
			cancelAllIsSilent,
	},
});
