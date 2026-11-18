import { contract } from "./run";
import { choose, INSERT, openFromGrip, SECOND } from "./insert-palette/page";
import { pickThree } from "./insert-palette/uploads";
import {
	cancelKeepsCaret,
	emptyState,
	filterAndEnter,
	insertAbove,
	pickers,
} from "./insert-palette/steps";

export default contract({
	component: "insert-palette",
	owner: "C",
	fixture: "blocks",
	surface: INSERT,
	open: {
		mouse: (page, at) => openFromGrip(page, at),
		keyboard: { caret: SECOND, keys: ["Escape", "block.insertBelow"] },
	},
	focusOnOpen: { role: "combobox", name: "Search blocks and media" },
	movement: "roving",
	escapeReturnsTo: "editor",
	actions: [
		{
			name: "Table below the block",
			at: SECOND,
			run: (page) => choose(page, "Table"),
			bytes: "insert-palette.table.mdx",
			range: [SECOND],
		},
		{
			name: "Divider below the block",
			at: SECOND,
			run: (page) => choose(page, "Divider"),
			bytes: "insert-palette.divider.mdx",
			range: [SECOND],
		},
		{
			name: "three files for Carousel in name order",
			at: SECOND,
			run: (page) => pickThree(page, "Carousel"),
			bytes: "blocks.carousel-3.mdx",
			range: [SECOND],
		},
		{
			name: "three files for Image become one Carousel",
			at: SECOND,
			run: (page) => pickThree(page, "Image"),
			bytes: "blocks.carousel-3.mdx",
			range: [SECOND],
		},
	],
	outside: { x: 600, y: 600 },
	presses: ["block.insertAbove"],
	widths: [720, 1280],
	waive: {
		"viewport-gutter: Insert below":
			"2026-11-20: the block handle under the palette still has today's + button 3 px from the edge; option B removes it (lane C item C2, plan §5)",
	},
	na: {
		C3: "the rows show the text-style chords (⌥⌘1 to ⌥⌘6, ⇧⌘7 to ⇧⌘9, ⇧⌘E) as a reference for typing, and the footer shows key hints; none of them acts inside the palette, whose own keys are pressed in C5, C6 and the steps",
		C8: "the palette has no disabled rows",
		C13: "the palette inserts next to the block that opened it; the block-menu contract carries the route-order target check for the grip and ⌘/ routes",
		C14: "the palette holds no state of its own; the blocks it inserts are saved bytes, checked by C9 and C10",
	},
	steps: {
		"Image and Carousel pick several files, Video and Panorama one": pickers,
		"Cancel in the picker leaves the caret in the origin block":
			cancelKeepsCaret,
		"⇧/ in block mode inserts above with the Above prefix": insertAbove,
		"typing filters, a confident match is highlighted and ↵ inserts it":
			filterAndEnter,
		"no match shows the empty state, ⌫ brings rows back": emptyState,
	},
});
