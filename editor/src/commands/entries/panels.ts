import { SCOPES, type CommandEntry, type Scope } from "../types";

const MODAL: Scope[] = ["menu", "dialog"];

const outsideModals = SCOPES.filter((scope) => !MODAL.includes(scope));

const panel = (
	id: string,
	label: string,
	keys: string[],
	when: Scope[],
): CommandEntry => ({ id, label, keys, when, group: "Panels" });

export const panelEntries: CommandEntry[] = [
	panel("region.next", "Next region", ["Ctrl-Mod-j", "F6"], outsideModals),
	panel(
		"region.previous",
		"Previous region",
		["Shift-Ctrl-Mod-j", "Shift-F6"],
		outsideModals,
	),
	panel("field.next", "Commit and go to the next field", ["Enter"], ["field"]),
	panel(
		"field.leave",
		"Keep the text and leave the field",
		["Escape"],
		["field"],
	),
	panel("field.undo", "Undo in the field", ["Mod-z"], ["field"]),
	panel("field.redo", "Redo in the field", ["Mod-Shift-z"], ["field"]),
	panel("panel.close", "Close settings", ["Escape"], ["panel"]),
];
