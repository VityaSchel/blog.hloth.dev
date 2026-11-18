import { expect, type Page } from "@playwright/test";
import { settleFrames, snapshot, type EditorSelection } from "./editor";
import { caretAtWordLineEdge } from "./components";

type Range = { from: number; to: number };

type JoinRun = {
	component: string;
	word: string;
	at: number;
	edge: "start" | "end";
	keys: string[];
	expected: EditorSelection;
};

const caret = (at: number): EditorSelection => ({
	type: "text",
	from: at,
	to: at,
});

const node = (range: Range): EditorSelection => ({ type: "node", ...range });

export const joinRuns = (
	before: Range,
	silly: Range,
	between: Range,
): JoinRun[] => {
	expect([between.from, between.to]).toEqual([before.to, silly.from]);
	const end = {
		component: "Callout",
		word: "test",
		at: before.to - 2,
		edge: "end" as const,
	};
	const start = {
		component: "Callout",
		word: "силли",
		at: silly.from + 2,
		edge: "start" as const,
	};
	return [
		{ ...end, keys: ["Delete"], expected: node(between) },
		{ ...start, keys: ["Backspace"], expected: node(silly) },
		{ ...end, keys: ["Enter", "Backspace"], expected: caret(end.at) },
		{ ...end, keys: ["Enter", "Backspace", "Delete"], expected: node(between) },
		{ ...start, keys: ["Enter", "Backspace"], expected: caret(start.at) },
		{
			...start,
			keys: ["Enter", "Backspace", "Backspace"],
			expected: node(silly),
		},
	];
};

export const caretAtWordEdge = async (page: Page, run: JoinRun) => {
	const panel = page.getByRole("dialog");
	if (await panel.count()) {
		await panel.getByRole("button", { name: "Close settings" }).click();
		await expect(panel).toHaveCount(0);
	}
	const target = page
		.locator(`.postkit-content [data-component="${run.component}"]`, {
			hasText: run.word,
		})
		.last();
	await caretAtWordLineEdge(target, run.word, run.edge);
	await settleFrames(page);
	const { selection } = await snapshot(page);
	expect({ word: run.word, selection }).toEqual({
		word: run.word,
		selection: caret(run.at),
	});
};
