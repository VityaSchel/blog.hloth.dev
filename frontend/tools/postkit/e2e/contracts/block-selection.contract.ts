import type { Page } from "@playwright/test";
import { contract } from "./run";
import { blockOf, marqueeOver, texts } from "./block-selection/page";
import {
	countOnHandle,
	deleteUndoRedo,
	escapeReturns,
	moveTwoUp,
	selectAllTwice,
} from "./block-selection/steps";
import {
	clickEnds,
	marqueeEdge,
	marqueeLeft,
	marqueeRight,
	marqueeWide,
	shiftClickHandle,
	shiftClickText,
	textDrag,
	toolbarHides,
} from "./block-selection/steps-pointer";
import {
	russianLayout,
	selectionPaint,
	typingHint,
} from "./block-selection/steps-keys";
import { keyActions } from "./block-selection/actions-keys";
import { press } from "./keys";

const SECOND = "Second paragraph";
const THIRD = "Third paragraph";
const FIRST = "First paragraph";
const RANGE = [FIRST, SECOND, THIRD, "First item", "Second item"];

const extendDown = (times: number) => async (page: Page) => {
	for (let step = 0; step < times; step += 1)
		await press(page, "block.extendDown");
};

const extendUp = async (page: Page) => press(page, "block.extendUp");

export default contract({
	component: "block-selection",
	owner: "C",
	fixture: "blocks",
	surface: ".postkit-block-selection > .postkit-block-piece",
	scopes: ["blocks"],
	open: {
		mouse: (page, at) => marqueeOver(page, at ?? SECOND),
		keyboard: { caret: SECOND, keys: ["Escape"] },
	},
	focusOnOpen: { selector: ".postkit-content[contenteditable='true']" },
	actions: [
		{
			name: "⌫ deletes three",
			at: SECOND,
			prepare: extendDown(2),
			shortcut: "block.delete",
			bytes: "blocks.range-delete.mdx",
			range: RANGE,
		},
		{
			name: "⌦ deletes three",
			at: SECOND,
			prepare: extendDown(2),
			chord: "Delete",
			bytes: "blocks.range-delete.mdx",
			range: RANGE,
		},
		{
			name: "⌘D duplicates two",
			at: THIRD,
			prepare: extendDown(1),
			shortcut: "block.duplicate",
			bytes: "blocks.range-duplicate.mdx",
			range: [THIRD, "Second item"],
		},
		{
			name: "⇧⌘↑ moves two up",
			at: THIRD,
			prepare: extendUp,
			shortcut: "block.moveUp",
			bytes: "blocks.range-move-up.mdx",
			range: [FIRST, THIRD],
		},
		{
			name: "⇧⌘↓ moves two down",
			at: FIRST,
			prepare: extendDown(1),
			shortcut: "block.moveDown",
			bytes: "blocks.range-move-down.mdx",
			range: [FIRST, THIRD],
		},
		{
			name: "⌥⌘2 restyles every block",
			at: SECOND,
			prepare: extendDown(1),
			chord: "Mod-Alt-2",
			bytes: "blocks.range-heading2.mdx",
			range: [SECOND, THIRD],
		},
		{
			name: "Tab indents a list item",
			at: "Second item",
			prepare: async () => undefined,
			shortcut: "block.indent",
			bytes: "blocks.item-indent.mdx",
			range: ["First item", "Second item"],
		},
		{
			name: "⇧↓ extends",
			at: SECOND,
			prepare: async () => undefined,
			shortcut: "block.extendDown",
			effect: async (page) => {
				if ((await texts(page)).length !== 2)
					throw new Error("⇧↓ did not extend to two blocks");
			},
		},
		{
			name: "⌘A selects every block",
			at: SECOND,
			prepare: async () => undefined,
			shortcut: "block.selectAll",
			effect: async (page) => {
				if ((await texts(page)).length < 8)
					throw new Error("⌘A did not select every block");
			},
		},
		{
			name: "/ opens Insert below",
			at: SECOND,
			prepare: async () => undefined,
			shortcut: "block.insertBelow",
			effect: (page) =>
				page
					.getByRole("dialog")
					.or(page.getByRole("listbox"))
					.first()
					.waitFor(),
		},
		{
			name: "Esc goes back to typing",
			at: SECOND,
			prepare: async () => undefined,
			shortcut: "block.exit",
			effect: (page) => blockOf(page, SECOND).waitFor(),
		},
		...keyActions,
	],
	widths: [720, 1280],
	persist: { action: "⇧⌘↑ moves two up" },
	waive: {
		"viewport-gutter: Insert below":
			"2026-11-20: today's handle still has the + button 3 px from the edge; option B removes it (lane C item C2, plan §5)",
	},
	na: {
		C5: "block mode has no items to rove: ↑ / ↓ step and ⇧↑ / ⇧↓ extend the selection, pressed as actions and in the steps",
		C6: "block mode is the editor's own selection, not a popup: the step 'Esc then Esc returns the caret' checks where Esc puts the caret and that typing works at once",
		C7: "a click outside the column starts a marquee (option B margin), it does not close anything; the step 'a click in a paragraph ends block mode' covers leaving by click",
		C8: "block mode has no disabled control; ⇧⌘↑ on the first block is a no-op covered by the unit table",
		C13: "block mode has one target, the selected blocks; the block menu contract carries the route-order target check",
	},
	steps: {
		"Esc then Esc returns the caret and typing works at once": escapeReturns,
		"⇧↓ twice selects three with the count on the handle": countOnHandle,
		"⌫ deletes three in one step with no toast, ⌘Z ⇧⌘Z ⌘Z": deleteUndoRedo,
		"⌘A twice selects all and Esc returns to typing": selectAllTwice,
		"⇧⌘↑ moves two together and stays native in text": moveTwoUp,
		"a marquee from the left gutter selects blocks, not text": marqueeLeft,
		"a marquee from the 6-px frame edge selects blocks": marqueeEdge,
		"a marquee from the right margin selects blocks": marqueeRight,
		"a marquee at 1280 from the gutter selects blocks": marqueeWide,
		"a text drag across blocks becomes block mode": textDrag,
		"the formatting toolbar hides in block mode": toolbarHides,
		"⇧-click on another handle extends": shiftClickHandle,
		"⇧-click on another block's text extends": shiftClickText,
		"a click in a paragraph ends block mode": clickEnds,
		"Firefox paints gold with no blue or teal on top, 720 and 1280":
			selectionPaint,
		"Russian layout: ⌘A twice and ⌥⌘2": russianLayout,
		"typing on a range shows the hint, one block types": typingHint,
	},
});
