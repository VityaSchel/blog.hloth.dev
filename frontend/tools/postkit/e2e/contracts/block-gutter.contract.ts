import { expect, type Page } from "@playwright/test";
import { contract } from "./run";
import { caretAt } from "../helpers/contract-page";
import { press } from "./keys";
import {
	FIRST,
	HANDLE,
	PALETTE,
	SECOND,
	THIRD,
	grip,
	hoverOn,
} from "./block-gutter/page";
import {
	menu,
	paletteAtGrip,
	pickDivider,
	pressGrip,
	row,
} from "./block-menu/page";
import {
	geometryFromModule,
	modSlashOpensMenu,
	panoramaBacking,
	shiftClickThree,
	shiftKeeps,
	slashOpensPalette,
	tabStays,
	typingHides,
	wheelMoves,
} from "./block-gutter/steps";

const divider = (key: "below" | "above") => async (page: Page) => {
	await caretAt(page, SECOND);
	await page.keyboard.press("Escape");
	if (key === "below") await press(page, "block.insertBelow");
	else await page.keyboard.press("?");
	await page
		.locator(PALETTE)
		.getByRole("option", { name: "Divider", exact: true })
		.click();
};

const menuRow = async (page: Page) => {
	await pressGrip(page);
	await row(menu(page), "Insert below").click();
	await paletteAtGrip(page);
	await pickDivider(page);
};

const describesGrip = (page: Page) =>
	grip(page).getAttribute("aria-description");

const followsEveryRoute = async (page: Page) => {
	const routes: [string, () => Promise<void>][] = [
		[SECOND, () => hoverOn(page, SECOND)],
		[
			FIRST,
			() => caretAt(page, FIRST).then(() => page.keyboard.press("Escape")),
		],
		[THIRD, () => hoverOn(page, THIRD)],
	];
	for (const [anchor, route] of routes) {
		await route();
		const lead = anchor.split(" ").slice(0, 3).join(" ");
		await expect.poll(() => describesGrip(page), anchor).toContain(lead);
	}
};

export default contract({
	component: "block-gutter",
	owner: "C",
	fixture: "blocks",
	surface: HANDLE,
	open: {
		mouse: (page, at) => hoverOn(page, at ?? SECOND),
		keyboard: { caret: SECOND, keys: ["Escape"] },
	},
	focusOnOpen: { selector: ".postkit-content[contenteditable='true']" },
	actions: [
		{
			name: "Esc, / and Divider write a divider below the block",
			at: SECOND,
			run: divider("below"),
			bytes: "blocks.divider-below.mdx",
			range: [SECOND],
		},
		{
			name: "Esc, ⇧/ and Divider write a divider above the block",
			at: SECOND,
			run: divider("above"),
			bytes: "blocks.divider-above.mdx",
			range: ["First paragraph", SECOND],
		},
		{
			name: "the grip, its Insert below row and Divider write a divider below the block",
			at: SECOND,
			run: menuRow,
			bytes: "blocks.divider-below.mdx",
		},
	],
	widths: [720, 1280],
	na: {
		C3: "the grip tooltip prints ⌘/ and the hint prints /; neither acts on the grip itself: the steps 'Esc then / opens the palette with the grip open' and 'Esc then ⌘/ opens the menu with the grip open' press both and check what they open, and the actions press / and ⇧/ for bytes",
		C5: "the gutter is one button, so it has no arrow-key model (chrome §3.9)",
		C6: "the gutter is not a popup: Esc from a caret shows the grip on the block (C2), the block-selection contract's step 'Esc then Esc returns the caret' covers the second Esc, and the steps here check that Esc closes the palette and the menu the grip opened",
		C8: "the grip is never disabled (chrome §3.5); a footnote definition's grip only drops the drag and the Insert rows, checked by real-post-footnotes-section a2",
		C7: "hovering opens nothing to dismiss: the grip follows the pointer, and the steps check that typing and scrolling hide it and that a pointer move brings it back",
		C13: "the handle has no close: Esc in block mode shows it (chrome §3.6), so the step 'the grip follows hover, Esc and hover in that order' checks the target of each route without closing, and block-menu C13 reopens the grip's menu in every route order",
		C14: "the gutter holds no state; the blocks it inserts are saved bytes, checked by C9 and C10",
	},
	steps: {
		"the grip follows hover, Esc and hover in that order": ({ page }) =>
			followsEveryRoute(page),
		"Shift, ⌘ and ⌥ alone keep the handle": shiftKeeps,
		"typing hides it until the pointer moves 4 px": typingHides,
		"Esc then / opens the palette with the grip open": slashOpensPalette,
		"Esc then ⌘/ opens the menu with the grip open": modSlashOpensMenu,
		"⇧-click on a third block's grip selects three blocks": shiftClickThree,
		"a 300-px wheel scroll leaves the handle on the block under the pointer":
			wheelMoves,
		"Tab in block mode keeps focus in the editor and the block selected":
			tabStays,
		"the grip and the text sit where gutterLayout puts them at 720 and 1280":
			geometryFromModule,
		"the grip over the panorama has a --background backing": panoramaBacking,
	},
});
