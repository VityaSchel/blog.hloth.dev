import type { Command } from "prosemirror-state";
import {
	enterCard,
	leaveCard,
	removeCard,
	retryCard,
} from "../../plugins/upload-keys";
import type { CommandEntry, Scope } from "../types";

const entry = (
	id: string,
	label: string,
	keys: string[],
	when: Scope[],
	run: Command,
): CommandEntry => ({ id, label, keys, when, group: "Uploads", run });

export const uploadEntries: CommandEntry[] = [
	entry(
		"upload.focusBelow",
		"Focus the upload card below",
		["ArrowDown"],
		["text"],
		enterCard(1),
	),
	entry(
		"upload.focusAbove",
		"Focus the upload card above",
		["ArrowUp"],
		["text"],
		enterCard(-1),
	),
	entry(
		"upload.cancel",
		"Cancel the upload, or remove a failed one",
		["Backspace", "Delete"],
		["upload-card"],
		removeCard,
	),
	entry(
		"upload.retry",
		"Retry the upload",
		["Enter"],
		["upload-card"],
		retryCard,
	),
	entry(
		"upload.leave",
		"Back to the text, the upload keeps going",
		["Escape"],
		["upload-card"],
		leaveCard(0),
	),
	entry(
		"upload.previous",
		"Previous card, or the text above",
		["ArrowUp", "ArrowLeft"],
		["upload-card"],
		leaveCard(-1),
	),
	entry(
		"upload.next",
		"Next card, or the text below",
		["ArrowDown", "ArrowRight"],
		["upload-card"],
		leaveCard(1),
	),
];
