import { expect, type Locator, type Page } from "@playwright/test";
import { contract } from "./run";
import { hoverBlockStart } from "../helpers/real-post";
import { press } from "./keys";

const RAW = "{/* postkit-contract-raw */}";
const EDITED = "{/* postkit-contract-edited */}";
const CURRENT_UI =
	"2026-11-20: the current source dialog (16 px padding, 12 px radius and the 2 px ring arrive with its panels §16 redesign, lane P, Phase E)";

const field = (surface: Locator) =>
	surface.getByRole("textbox", { name: "Block source" });

const openSource = async (page: Page) => {
	await hoverBlockStart(
		page,
		page.locator(".postkit-content .postkit-opaque").first(),
	);
	await page.getByRole("button", { name: "Block actions" }).click();
	await page
		.getByRole("menu", { name: "Block actions" })
		.getByRole("menuitem", { name: "Edit source" })
		.click();
};

const edit = (_page: Page, surface: Locator) => field(surface).fill(EDITED);

export default contract({
	component: "source-dialog",
	owner: "P",
	fixture: "blocks",
	surface: "[role='dialog'][aria-label='Block source']",
	open: { mouse: openSource },
	focusOnOpen: { role: "textbox", name: "Block source" },
	movement: "trap",
	escapeReturnsTo: "editor",
	actions: [
		{
			name: "Apply",
			prepare: edit,
			run: (_page, surface) =>
				surface.getByRole("button", { name: "Apply" }).click(),
			bytes: "source-dialog.apply.mdx",
			range: [RAW],
		},
		{
			name: "⌘↵ applies",
			prepare: edit,
			chord: "Mod-Enter",
			bytes: "source-dialog.apply.mdx",
			range: [RAW],
		},
	],
	steps: {
		"⌃⌘J and ⇧⌃⌘J never leave the modal dialog": async ({ page, open }) => {
			await open("mouse");
			const dialog = page.getByRole("dialog", { name: "Block source" });
			await expect(field(dialog)).toBeFocused();
			await press(page, "region.next");
			await expect(
				field(dialog),
				"⌃⌘J keeps focus in the dialog",
			).toBeFocused();
			await press(page, "region.previous");
			await expect(
				field(dialog),
				"⇧⌃⌘J keeps focus in the dialog",
			).toBeFocused();
		},
	},
	persist: {
		action: "Apply",
		check: (_page, surface) => expect(field(surface)).toHaveValue(EDITED),
	},
	waive: {
		"surface-radius": CURRENT_UI,
		"surface-padding": CURRENT_UI,
		"focus-ring: Block source": CURRENT_UI,
		"viewport-gutter: Insert below": `${CURRENT_UI}; the grip's Insert below button moves in with option B (lane C)`,
	},
	knownDefects: {
		"^C(6|7|10) ":
			"2026-11-20: found by T1 on 2026-11-02; closing the dialog by Escape, an outside click, Apply or ⌘↵ leaves focus on body, so the ⌘Z that follows reaches the browser and undoes nothing; fix: lane P, ui/SourcePanel.svelte focus return, Phase D",
		"^C5 ":
			"2026-11-20: found by T1 on 2026-11-02; in Firefox Shift+Tab from Close source leaves the modal for a page link (the contracts project runs in Firefox only); fix: lane P, ui/SourcePanel.svelte focus trap, Phase D",
	},
	na: {
		C2: "the current UI opens the dialog only from the block menu's Edit source row; no chord opens it (the block-menu contract owns that route)",
		C8: "the dialog has no disabled control",
		C13: "one dialog for the opaque block it was opened on, reached only through the block menu, whose contract carries the route-order target check",
	},
});
