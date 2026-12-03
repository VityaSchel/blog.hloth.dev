import type { Command } from "prosemirror-state";
import { chainCommands } from "prosemirror-commands";
import {
	extendItems,
	holdItems,
	leaveItems,
	removePicked,
	selectAllItems,
	stepItems,
} from "../../media/item-keys";
import { selectedItem } from "../../media/carousel";
import { sayUpload } from "../../media/live-regions";
import {
	carouselSelectParent,
	componentLeave,
} from "../../plugins/node-typing";
import {
	itemTitle,
	moveAt,
	removeAt,
	stepSelected,
} from "../../ui/content/carousel-list";
import type { CommandEntry, Scope } from "../types";

const entry = (
	id: string,
	label: string,
	keys: string[],
	when: Scope[],
	run?: Command,
): CommandEntry => ({ id, label, keys, when, group: "Carousel", run });

const announce = (text: string) => {
	if (typeof document !== "undefined") sayUpload(text, "polite");
};

const step =
	(delta: number): Command =>
	(state, dispatch) => {
		const stepped = stepSelected(state, delta);
		if (!stepped) return false;
		if (stepped.tr && dispatch) {
			dispatch(stepped.tr.scrollIntoView());
			const count = stepped.item.carousel.node.childCount;
			announce(itemTitle(stepped.item.index + delta, count));
		}
		return true;
	};

const move =
	(delta: number): Command =>
	(state, dispatch) => {
		const item = selectedItem(state);
		if (!item) return false;
		const tr = moveAt(state, item.carousel, item.index, delta);
		if (tr && dispatch) dispatch(tr);
		return true;
	};

export const removeSelectedItem: Command = (state, dispatch) => {
	const item = selectedItem(state);
	if (!item) return false;
	dispatch?.(removeAt(state, item.carousel, item.index));
	return true;
};

export const carouselEntries: CommandEntry[] = [
	entry(
		"carousel.prev",
		"Previous item",
		["ArrowLeft"],
		["carousel-item"],
		chainCommands(stepItems(-1), step(-1)),
	),
	entry(
		"carousel.next",
		"Next item",
		["ArrowRight"],
		["carousel-item"],
		chainCommands(stepItems(1), step(1)),
	),
	entry(
		"carousel.extendLeft",
		"Add the previous item",
		["Shift-ArrowLeft"],
		["carousel-item"],
		extendItems(-1),
	),
	entry(
		"carousel.extendRight",
		"Add the next item",
		["Shift-ArrowRight"],
		["carousel-item"],
		extendItems(1),
	),
	entry(
		"carousel.selectAll",
		"Select every item",
		["Mod-a"],
		["carousel-item"],
		selectAllItems,
	),
	entry(
		"carousel.moveLeft",
		"Move item left",
		["Shift-Mod-ArrowLeft"],
		["carousel-item"],
		chainCommands(move(-1), holdItems),
	),
	entry(
		"carousel.moveRight",
		"Move item right",
		["Shift-Mod-ArrowRight"],
		["carousel-item"],
		chainCommands(move(1), holdItems),
	),
	entry(
		"carousel.removeItem",
		"Remove item",
		["Backspace", "Delete"],
		["carousel-item"],
		chainCommands(removePicked, removeSelectedItem),
	),
	entry(
		"carousel.selectParent",
		"Select the carousel",
		["Escape"],
		["carousel-item"],
		chainCommands(leaveItems, carouselSelectParent),
	),
	entry("carousel.rowUp", "Move up", ["Shift-Mod-ArrowUp"], ["carousel-list"]),
	entry(
		"carousel.rowDown",
		"Move down",
		["Shift-Mod-ArrowDown"],
		["carousel-list"],
	),
	entry("carousel.rowMenu", "Item menu", ["Mod-/"], ["carousel-list"]),
	entry(
		"carousel.rowRemove",
		"Remove",
		["Backspace", "Delete"],
		["carousel-list"],
	),
	entry(
		"carousel.itemPrev",
		"Previous item",
		["Alt-Mod-ArrowUp"],
		["carousel-list"],
	),
	entry(
		"carousel.itemNext",
		"Next item",
		["Alt-Mod-ArrowDown"],
		["carousel-list"],
	),
	entry(
		"carousel.nextAlt",
		"Next item's alt text",
		["Mod-Enter"],
		["carousel-list"],
	),
];

export const componentEntries: CommandEntry[] = [
	{
		id: "component.leave",
		label: "Back to typing",
		keys: ["Escape"],
		when: ["component"],
		group: "Editing",
		run: componentLeave,
	},
	{
		id: "component.typeAfter",
		label: "Type a new paragraph after it",
		keys: ["a"],
		when: ["component"],
		group: "Editing",
	},
];
