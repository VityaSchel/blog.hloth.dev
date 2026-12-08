import { expect } from "@playwright/test";
import { contract } from "./run";
import {
	MENU,
	TABLE_RANGE,
	headerSwitch,
	openTableMenu,
	table,
	tableFacts,
} from "./table-header/page";
import {
	alignmentKept,
	keyboardRoute,
	offTypeOn,
	oneRow,
} from "./table-header/steps";

const MENU_SHELL =
	"the block menu itself (focus, roving, Escape, geometry, reopen) is block-menu.contract.ts's (lane C)";

export default contract({
	component: "table-header",
	owner: "C",
	fixture: "real-post",
	surface: MENU,
	open: { mouse: (page, at) => openTableMenu(page, at) },
	actions: [
		{
			name: "Header row off",
			item: "Header row",
			role: "menuitemcheckbox",
			bytes: "table-header.off.mdx",
			range: [TABLE_RANGE],
		},
	],
	persist: {
		action: "Header row off",
		check: async (page) => {
			await expect(headerSwitch(page)).toHaveAttribute("aria-checked", "false");
			expect(await tableFacts(table(page))).toMatchObject({
				head: false,
				th: 0,
			});
		},
	},
	na: {
		C2: "the keyboard route (⌘/ in a cell, ↓, Space or ↵) is the step below; every cell text of the real post's table also sits earlier in a code block, so an open.keyboard caret anchor would land there",
		C3: "Header row has no chord",
		C4: MENU_SHELL,
		C5: MENU_SHELL,
		C6: MENU_SHELL,
		C8: "Header row is never disabled: any table can drop its header, and a headless table always has a first row to promote",
		C12: MENU_SHELL,
		C13: MENU_SHELL,
	},
	steps: {
		"off writes an empty header row and draws none (editor and page), typing goes into body cells, on promotes the first row; each ⌘Z gives the bytes back":
			offTypeOn,
		"a one-row table goes headless with its row as the body and comes back (bytes, ⌘Z)":
			oneRow,
		"off and on keep every alignment marker (bytes, ⌘Z)": alignmentKept,
		"⌘/ in a cell, ↓ to Header row, Space switches it off and ↵ back on (bytes)":
			keyboardRoute,
	},
});
