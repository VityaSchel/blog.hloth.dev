import type { Transaction } from "prosemirror-state";
import { ReplaceStep, type Step } from "prosemirror-transform";

export const HISTORY = "history$";

const FOREIGN_EVENTS = new Set(["paste", "drop", "cut"]);

export type InputKind = "typed" | "foreign" | "composing" | "none";

export const touches = (tr: Transaction, from: number, to: number) =>
	tr.mapping.maps.some((map, index) => {
		const rest = tr.mapping.slice(index + 1);
		let hit = false;
		map.forEach((_oldStart, _oldEnd, start, end) => {
			if (rest.map(start, -1) <= to && rest.map(end, 1) >= from) hit = true;
		});
		return hit;
	});

const inlineStep = (step: Step) =>
	step instanceof ReplaceStep &&
	step.slice.openStart === 0 &&
	step.slice.openEnd === 0 &&
	step.slice.content.content.every((node) => node.isInline);

export const inputKind = (tr: Transaction): InputKind => {
	if (!tr.docChanged) return "none";
	if (tr.getMeta("composition") !== undefined) return "composing";
	if (FOREIGN_EVENTS.has(tr.getMeta("uiEvent") as string)) return "foreign";
	if (tr.getMeta(HISTORY) !== undefined) return "foreign";
	if (tr.getMeta("addToHistory") === false) return "foreign";
	return tr.steps.every(inlineStep) ? "typed" : "foreign";
};

export const erasedInside = (tr: Transaction, from: number, to: number) =>
	inputKind(tr) === "typed" &&
	tr.steps.every(
		(step) =>
			step instanceof ReplaceStep &&
			step.slice.size === 0 &&
			step.from > from &&
			step.to <= to,
	);
