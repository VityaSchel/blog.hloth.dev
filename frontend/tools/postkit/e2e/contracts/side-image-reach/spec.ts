import type { Page } from "@playwright/test";
import type { Contract } from "../../helpers/contract-types";
import { settleFrames } from "../../helpers/editor";
import { IMAGE_RANGE, standalone } from "../image-blur/page";
import { ADD, decoded, MENU, menu } from "./page";
import { leftGripReachable } from "./steps-grip";
import {
	hotkeyOnSide,
	rightClickOpens,
	rowsFit,
	settingsAddCaption,
	textAddCaption,
} from "./steps";

const MENU_OWN = "the Block actions menu itself is the block-menu contract's";

const rightClickImage = async (page: Page) => {
	const image = await decoded(page, await standalone(page));
	const box = (await image.boundingBox())!;
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, {
		button: "right",
	});
	await settleFrames(page);
};

export const spec: Contract = {
	component: "side-image-reach",
	owner: "C",
	fixture: "real-post",
	surface: MENU,
	open: { mouse: rightClickImage },
	actions: [
		{
			name: ADD,
			run: async (page) => {
				await menu(page)
					.getByRole("menuitem", { name: ADD, exact: true })
					.click();
				await settleFrames(page);
				await page.keyboard.type("Under the picture");
			},
			bytes: "side-image-reach.text-caption.mdx",
			range: [IMAGE_RANGE],
		},
	],
	na: {
		C2: "⌘/ on a selected image is the step below; a right-click is this contract's route",
		C3: `Add caption has no chord of its own; ${MENU_OWN} (C3)`,
		C4: `${MENU_OWN} (C4)`,
		C5: `${MENU_OWN} (C5)`,
		C6: `${MENU_OWN} (C6)`,
		C7: `${MENU_OWN} (C7)`,
		C8: "Add caption shows only where it runs; it is never disabled",
		C12: "the menu's geometry is the block-menu contract's; the steps measure the settings rows and the grip",
		C13: "one target, the right-clicked image; the block-menu contract carries the route-order check",
		C14: "edits are bytes on disk (C9); the menu is not persisted",
	},
	steps: {
		"switch rows hold their descriptions in the image settings at 720 and 1280":
			rowsFit,
		"a right-click on a right side image opens Block actions with Add caption, never the native menu or the settings (bytes, ⌘Z)":
			rightClickOpens("right"),
		"a right-click on a left side image opens Block actions with Add caption, never the native menu or the settings (bytes, ⌘Z)":
			rightClickOpens("left"),
		"a side image's settings offer Add caption until it has one (bytes, ⌘Z)":
			settingsAddCaption,
		"an image in the text gets its caption from its settings (bytes, ⌘Z)":
			textAddCaption,
		"the left side image's grip is reachable from the text and from the gutter at 720 and 1280":
			leftGripReachable,
		"⌘/ on a selected side image opens its Block actions with Add caption at 720 and 1280":
			hotkeyOnSide,
	},
};
