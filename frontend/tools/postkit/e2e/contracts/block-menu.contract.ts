import { expect, type Page } from "@playwright/test";
import { contract } from "./run";
import {
	FIRST,
	HEADING,
	LAST,
	MENU,
	SECOND,
	THIRD,
	gripMenu,
	paletteAtGrip,
	pickDivider,
	row,
	targetText,
} from "./block-menu/page";
import {
	checkedOnOpen,
	copyMdx,
	d1Probe,
	escBackspace,
	escTypes,
	mouseOpenThenArrow,
	rangeRoute,
	rightClickSelected,
	rightClickText,
} from "./block-menu/steps";
import { styleChords, turnIntoHeading } from "./block-menu/steps-style";

const noop = async () => undefined;

const insertRow = (name: string) => async (page: Page) => {
	await row(page.locator(MENU), name).click();
	await paletteAtGrip(page);
	await pickDivider(page);
};

const paletteOpen = async (page: Page) => {
	await paletteAtGrip(page);
	await expect(page.locator(MENU)).toBeHidden();
};

export default contract({
	component: "block-menu",
	owner: "C",
	fixture: "blocks",
	surface: MENU,
	open: {
		mouse: (page, at) => gripMenu(page, at ?? SECOND),
		keyboard: { caret: SECOND, keys: ["Meta+/"] },
	},
	focusOnOpen: { role: "menuitem", name: "Insert below" },
	movement: "roving",
	escapeReturnsTo: "editor",
	actions: [
		{
			name: "Duplicate",
			item: "Duplicate",
			shortcut: "block.duplicate",
			prepare: noop,
			at: SECOND,
			bytes: "blocks.duplicate-second.mdx",
		},
		{
			name: "Move up",
			item: "Move up",
			shortcut: "block.moveUp",
			prepare: noop,
			at: SECOND,
			bytes: "blocks.move-second-up.mdx",
			range: [FIRST, SECOND],
		},
		{
			name: "Move down",
			item: "Move down",
			shortcut: "block.moveDown",
			prepare: noop,
			at: SECOND,
			bytes: "blocks.move-second-down.mdx",
			range: [SECOND, THIRD],
		},
		{
			name: "Delete",
			item: "Delete",
			shortcut: "block.delete",
			prepare: noop,
			at: SECOND,
			bytes: "blocks.delete-second.mdx",
		},
		{
			name: "Insert below writes a divider below the block",
			at: SECOND,
			run: insertRow("Insert below"),
			bytes: "blocks.divider-below.mdx",
		},
		{
			name: "Insert above writes a divider above the block",
			at: SECOND,
			run: insertRow("Insert above"),
			bytes: "blocks.divider-above.mdx",
			range: [FIRST, SECOND],
		},
		{
			name: "/ in the open menu opens the palette at the grip",
			item: "Insert below",
			shortcut: "block.insertBelow",
			prepare: noop,
			at: SECOND,
			effect: paletteOpen,
		},
		{
			name: "⇧/ in the open menu opens the palette above",
			item: "Insert above",
			shortcut: "block.insertAbove",
			prepare: noop,
			at: SECOND,
			effect: paletteOpen,
		},
		{
			name: "Turn into Heading 2",
			at: SECOND,
			run: turnIntoHeading,
			bytes: "blocks.second-heading2.mdx",
		},
	],
	disabled: [
		{ caret: HEADING, item: "Move up" },
		{ caret: LAST, item: "Move down" },
	],
	widths: [720, 1280],
	reopen: {
		mouse: [SECOND, THIRD],
		keyboard: FIRST,
		target: targetText,
	},
	na: {
		C14: "the menu keeps no state of its own; every row's edit is saved bytes, checked by C9 and C10, and C13 checks that each open targets the latest block",
	},
	steps: {
		"D1: ⌘/ on the first paragraph, Esc, the grip on the heading, Duplicate duplicates the heading":
			d1Probe,
		"a mouse open highlights no row and ↓ lands on Insert below":
			mouseOpenThenArrow,
		"⌘C with the menu open writes the block's MDX": copyMdx,
		"grip click, Esc, ⌫ deletes the block": escBackspace,
		"grip click, Esc, a types at the block's end": escTypes,
		"right-click on text keeps the native menu": rightClickText,
		"right-click on a block-selected block opens the menu at the pointer":
			rightClickSelected,
		"⇧↓ ⇧↓ then the grip opens the range menu and deletes 3 blocks": rangeRoute,
		"↓ then → opens the style list with the checked row focused": checkedOnOpen,
		"every chord the style list shows restyles the block": styleChords,
	},
});
