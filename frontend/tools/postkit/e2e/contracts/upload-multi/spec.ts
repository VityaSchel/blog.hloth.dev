import { expect } from "@playwright/test";
import type { Contract } from "../../helpers/contract-types";
import { CARD } from "../upload-progress/page";
import {
	ACCEPT_TOKENS,
	ANCHOR,
	PICKED,
	answerAll,
	card,
	mediaOf,
	paletteRow,
	pngs,
} from "./page";
import {
	appendOneUndo,
	blankBecomesCarousel,
	dropThree,
	oneFails,
	pasteUploads,
	pickersTakeSeveral,
} from "./steps";

export const spec: Contract = {
	component: "upload-multi",
	owner: "M",
	fixture: "uploads",
	surface: CARD,
	open: {
		mouse: async (page) => {
			await mediaOf(page);
			const picker = await paletteRow(page, "Carousel");
			await picker.setFiles(pngs(PICKED));
			for (const name of PICKED) await expect(card(page, name)).toBeVisible();
		},
		chooser: { multiple: true, accept: ACCEPT_TOKENS.media },
	},
	actions: [
		{
			name: "three files picked for Carousel form one carousel in file-name order",
			at: ANCHOR,
			run: (page) => answerAll(page, PICKED.length),
			bytes: "uploads.carousel-3.mdx",
			range: [ANCHOR],
		},
	],
	na: {
		C2: "files arrive through a picker, a drop or a paste; the palette's keyboard route is the insert-palette contract's",
		C3: "the cards show no shortcut; their keys are upload-keys.ts",
		C4: "an upload card never takes focus on its own (panels 17)",
		C5: "keyboard movement into the cards is upload-keys.ts",
		C6: "Esc in the picker is the browser's; the insert-palette contract checks the caret after a canceled pick",
		C7: "a card is not a popover; an outside click leaves it working",
		C8: "nothing in a multi-file upload is disabled",
		C12: "the cards' geometry at 720 and 1280 is the upload-progress contract's and the upload-card goldens'",
		C13: "a pick, a drop and a paste each run once as their own step; there is no menu target to go stale",
		C14: "cards are not saved; the inserted carousel is bytes on disk (C9)",
	},
	steps: {
		"Image, Carousel and the asset field open a picker that takes several files, accept compared as tokens":
			pickersTakeSeveral,
		"three files dropped on a gap reserve slots in name order and insert one carousel":
			dropThree,
		"a pasted image uploads like a drop": pasteUploads,
		"a failed file leaves a carousel of the two done files and its card after the strip":
			oneFails,
		"files dropped on the strip append in order, and one ⌘Z removes them all":
			appendOneUndo,
		"three files chosen on a blank Image turn it into one carousel":
			blankBecomesCarousel,
	},
};
