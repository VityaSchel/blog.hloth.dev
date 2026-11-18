import { expect, test } from "bun:test";
import type { PlannedStory } from "blog.hloth.dev-editor/src/gallery/registry.ts";
import { ariaOnlyShare, budgetProblems, FILE_CAP, MB } from "./golden-budget";

const story = (
	id: string,
	group: PlannedStory["group"],
	widths = [720],
): PlannedStory => ({
	id,
	kind: "view",
	group,
	capture: ["[data-gallery-capture]"],
	masks: [],
	waive: {},
	states: [
		{
			name: "open",
			ariaOnly: false,
			widths: widths as PlannedStory["states"][0]["widths"],
			actions: [],
		},
		{ name: "keyboard", ariaOnly: true, widths: [720], actions: [] },
	],
});

const filesFor = (id: string, bytes: number) => [
	{ relative: `${id}/open.720.light.png`, bytes },
	{ relative: `${id}/open.720.dark.png`, bytes },
	{ relative: `${id}/open.aria.yml`, bytes: 100 },
	{ relative: `${id}/keyboard.aria.yml`, bytes: 100 },
];

test("a complete set under the caps passes", () => {
	expect(
		budgetProblems(filesFor("menu", 30_000), [story("menu", "chrome")])
			.problems,
	).toEqual([]);
});

test("a file over 200 KB, a group over its cap and the total cap fail on bytes", () => {
	const big = budgetProblems(filesFor("menu", FILE_CAP + 1), [
		story("menu", "chrome"),
	]);
	expect(big.problems).toEqual([
		expect.stringContaining("menu/open.720.light.png: 200 KB"),
		expect.stringContaining("menu/open.720.dark.png"),
	]);
	const plan = Array.from({ length: 30 }, (_, index) =>
		story(`s${index}`, "chrome"),
	);
	const files = plan.flatMap((entry) => filesFor(entry.id, 190_000));
	const { problems } = budgetProblems(files, plan);
	expect(problems).toContain("group chrome: 11.40 MB, cap 11.00 MB");
	const huge = Array.from({ length: 100 }, (_, index) =>
		story(`p${index}`, "panels"),
	);
	const total = budgetProblems(
		huge.flatMap((entry) => filesFor(entry.id, 190_000)),
		huge,
	);
	expect(total.problems[0]).toBe(
		`goldens total ${(38).toFixed(2)} MB, cap ${((36 * MB) / MB).toFixed(2)} MB`,
	);
});

test("orphans, holes and width caps are reported", () => {
	const files = [
		...filesFor("menu", 1000),
		{ relative: "menu/gone.720.light.png", bytes: 10 },
	];
	const { problems } = budgetProblems(files.slice(1), [
		story("menu", "chrome"),
	]);
	expect(problems).toContain(
		"menu/gone.720.light.png: orphan, no story state shoots it",
	);
	expect(problems).toContain(
		"menu/open.720.light.png: hole, the state has no golden yet",
	);
	const wide = Array.from({ length: 71 }, (_, index) =>
		story(`w${index}`, "content", [720, 1280]),
	);
	const result = budgetProblems(
		wide.flatMap((entry) => [
			...filesFor(entry.id, 10),
			{ relative: `${entry.id}/open.1280.light.png`, bytes: 10 },
			{ relative: `${entry.id}/open.1280.dark.png`, bytes: 10 },
		]),
		wide,
	);
	expect(result.problems).toEqual(["71 states shoot at 1280, cap 70"]);
});

test("the ariaOnly share is reported per group, not enforced", () => {
	expect(ariaOnlyShare([story("menu", "chrome")])[0]).toEqual({
		group: "chrome",
		states: 2,
		share: 0.5,
		target: 0.3,
	});
});
