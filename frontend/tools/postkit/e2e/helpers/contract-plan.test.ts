import { describe, expect, test } from "bun:test";
import {
	coverageOf,
	holesOf,
	knownDefectOf,
	knownDefectProblems,
	planContract,
	pressedIds,
	pressedInSource,
	testTitle,
} from "./contract-plan";
import type { Contract } from "./contract-types";

const noop = async () => undefined;

const menu: Contract = {
	component: "block-menu",
	owner: "C",
	fixture: "blocks",
	surface: "[role=menu]",
	scopes: ["blocks"],
	open: {
		mouse: noop,
		keyboard: { caret: "Second paragraph", keys: ["block.menu"] },
	},
	focusOnOpen: { role: "menuitem", name: "Turn into" },
	movement: "roving",
	escapeReturnsTo: "editor",
	actions: [
		{
			name: "Duplicate",
			item: "Duplicate",
			shortcut: "block.duplicate",
			bytes: "blocks.duplicate-second.mdx",
		},
		{ name: "Delete", item: "Delete", bytes: "blocks.delete-second.mdx" },
		{ name: "Copy", item: "Copy", shortcut: "block.copy", effect: noop },
	],
	disabled: [{ caret: "First heading", item: "Move up" }],
	widths: [720, 1280],
	reopen: {
		mouse: ["First", "Third"],
		keyboard: "Second",
		target: noop as never,
	},
	na: { C14: "a menu keeps no state" },
	steps: { "Turn into walks the diagonal": noop },
};

describe("contract plan", () => {
	test("each checklist item and each action becomes a test", () => {
		const names = planContract(menu).map((planned) => testTitle(menu, planned));
		expect(names).toContain("block-menu · C1 opens by mouse");
		expect(names).toContain("block-menu · C3 shortcut · Duplicate");
		expect(names).toContain("block-menu · C3 every shown shortcut is declared");
		expect(names).toContain("block-menu · C8 disabled · Move up");
		expect(names).toContain("block-menu · C9 bytes · Delete");
		expect(names).toContain("block-menu · C10 undo · Duplicate");
		expect(names).toContain("block-menu · C12 geometry · 1280");
		expect(names).toContain("block-menu · step Turn into walks the diagonal");
		expect(names.filter((name) => name.includes(" C9 "))).toHaveLength(2);
		expect(names.some((name) => name.includes(" C14 "))).toBe(false);
	});

	test("na is recorded with its reason and nothing is a hole", () => {
		expect(coverageOf(menu).C14).toEqual({
			state: "na",
			reason: "a menu keeps no state",
		});
		expect(holesOf(menu)).toEqual([]);
	});

	test("an undeclared item without na is a hole", () => {
		const bare: Contract = { ...menu, reopen: undefined, disabled: [], na: {} };
		expect(holesOf(bare)).toEqual(["C8", "C13", "C14"]);
	});

	test("a file-picker opener has no surface geometry or outside click", () => {
		const picker: Contract = {
			...menu,
			open: { mouse: noop, chooser: { multiple: true } },
			actions: [],
		};
		const coverage = coverageOf(picker);
		expect(coverage.C7.state).toBe("hole");
		expect(coverage.C12.state).toBe("hole");
		expect(coverage.C1.state).toBe("tests");
	});

	test("pressed ids gather shortcuts, keyboard keys and declared presses", () => {
		expect(pressedIds({ ...menu, presses: ["history.undo"] })).toEqual([
			"block.duplicate",
			"block.copy",
			"block.menu",
			"history.undo",
		]);
	});

	test("ids pressed in steps and row files count, other calls do not", () => {
		const source = `await press(page, "block.extendUp");
			await extend(page, "block.extendDown", 2);
			await pressStep(page, 'block.exit');
			registryEntry("block.copy");
			await page.keyboard.press("Escape");`;
		expect(pressedInSource(source)).toEqual([
			"block.extendUp",
			"block.extendDown",
			"block.exit",
		]);
	});

	test("known defects are dated expected failures on generated tests", () => {
		const spec: Contract = {
			...menu,
			knownDefects: {
				"^C1 ": "2026-11-20: focus stays on body",
				"^C2 ": "no date",
				"^C99 ": "2026-11-20: matches nothing",
			},
		};
		const title = `${menu.component} · C1 opens by mouse`;
		expect(knownDefectOf(spec, title, "2026-11-03")).toBe(
			"known defect until 2026-11-20: focus stays on body",
		);
		expect(knownDefectOf(spec, title, "2026-11-21")).toBeUndefined();
		expect(
			knownDefectOf(spec, `${menu.component} · C9 x`, "2026-11-03"),
		).toBeUndefined();
		expect(knownDefectProblems(spec, "2026-11-03")).toEqual([
			`${menu.component} knownDefects "^C2 ": the reason must start with "YYYY-MM-DD: "`,
			`${menu.component} knownDefects "^C99 ": matches no generated test`,
		]);
		expect(knownDefectProblems(spec, "2026-11-21")[0]).toContain(
			"expired on 2026-11-20",
		);
	});
});
