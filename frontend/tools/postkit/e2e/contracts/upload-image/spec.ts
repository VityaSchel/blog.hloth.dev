import { expect } from "@playwright/test";
import type { Contract } from "../../helpers/contract-types";
import { CARD } from "../upload-progress/page";
import {
	ACCEPT_TOKENS,
	ANCHOR,
	answer,
	card,
	mediaOf,
	paletteRow,
	pngs,
} from "../upload-multi/page";
import {
	anchorDeleted,
	droppedSelected,
	realAvif,
	restartKeepsSaving,
} from "./steps";

export const spec: Contract = {
	component: "upload-image",
	owner: "M",
	fixture: "uploads",
	surface: CARD,
	open: {
		mouse: async (page) => {
			await mediaOf(page);
			const picker = await paletteRow(page, "Image");
			await picker.setFiles(pngs(["photo.png"]));
			await expect(card(page, "photo.png")).toBeVisible();
		},
		chooser: { multiple: true, accept: ACCEPT_TOKENS.image },
	},
	actions: [
		{
			name: "one picked image lands below the anchor",
			at: ANCHOR,
			run: (page) => answer(page),
			bytes: "uploads.image.mdx",
			range: [ANCHOR],
		},
	],
	na: {
		C2: "files arrive through a picker, a drop or a paste; the palette's keyboard route is the insert-palette contract's",
		C3: "the card shows no shortcut; its keys are upload-keys.ts",
		C4: "an upload card never takes focus on its own (panels 17)",
		C5: "keyboard movement into the card is upload-keys.ts",
		C6: "Esc in the picker is the browser's; the insert-palette contract checks the caret after a canceled pick",
		C7: "a card is not a popover; an outside click leaves it working",
		C8: "nothing in an upload is disabled before Saving; the disabled Cancel is upload-progress's",
		C12: "the card's geometry at 720 and 1280 is the upload-progress contract's and the upload-card goldens'",
		C13: "one card per file, opened only by the file landing; there is no second route",
		C14: "a card is not saved; the inserted image is bytes on disk (C9)",
	},
	steps: {
		"deleting the anchor paragraph keeps the upload going, and ⌘Z restores the paragraph exactly with the card":
			anchorDeleted,
		"a single dropped image lands as a selected Image block with its settings closed":
			droppedSelected,
		"a real AVIF is re-encoded under a hashed name; ⌘Z removes it and ⇧⌘Z brings back the bytes and the file":
			realAvif,
		"after a landed upload, a dev-server restart and typing save with no conflict":
			restartKeepsSaving,
	},
};
