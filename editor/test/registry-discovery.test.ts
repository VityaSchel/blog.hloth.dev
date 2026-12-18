import { describe, expect, test } from "bun:test";
import { collectEntries, entriesOf, lazyList } from "../src/commands/collect";
import { entryModules } from "../src/commands/entry-modules";
import { conflicts, entryById, registry } from "../src/commands/registry";
import type { CommandEntry } from "../src/commands/types";
import { entryFileNames, loadEntryFiles } from "./registry-files";

const entry = (id: string, keys: string, when: CommandEntry["when"]) =>
	({ id, label: id, keys: [keys], when, group: "Blocks" }) as CommandEntry;

describe("the registry reads every file under commands/entries", () => {
	test("discovery finds exactly the files on disk", () => {
		expect(Object.keys(entryModules())).toEqual(
			entryFileNames().map((name) => `./entries/${name}`),
		);
	});

	test("every entries file exports at least one entry array", async () => {
		for (const { file, entries } of await loadEntryFiles())
			expect([file, entries.length > 0]).toEqual([file, true]);
	});

	test("the registry holds every entry of every file, each id once", async () => {
		const ids = (await loadEntryFiles()).flatMap(({ entries }) =>
			entries.map(({ id }) => id),
		);
		expect(registry.map(({ id }) => id).sort()).toEqual([...ids].sort());
		expect(new Set(ids).size).toBe(ids.length);
	});

	test("the registry behaves as a plain array", () => {
		expect(Array.isArray(registry)).toBe(true);
		expect([...registry].length).toBe(registry.length);
		expect(registry.length).toBeGreaterThan(10);
		expect(Object.keys(registry).length).toBe(registry.length);
		expect(entryById("mark.bold", registry)?.keys).toEqual(["Mod-b"]);
	});
});

describe("collecting entries from lane files", () => {
	const blocks = entry("block.menu", "Mod-/", ["text", "blocks"]);
	const carousel = entry("carousel.rowMenu", "Mod-/", ["carousel-list"]);
	const modules = {
		"./entries/text.ts": {
			textEntries: [entry("mark.bold", "Mod-b", ["text"])],
		},
		"./entries/blocks.ts": {
			blockEntries: [blocks],
			BLOCK_LIMIT: 3,
			helper: () => true,
			labels: ["Duplicate"],
		},
		"./entries/carousel.ts": { default: [carousel] },
	};

	test("a new file is picked up without a registry edit, in file order", () => {
		expect(collectEntries(modules).map(({ id }) => id)).toEqual([
			"block.menu",
			"carousel.rowMenu",
			"mark.bold",
		]);
	});

	test("exports that are not entry arrays are ignored", () => {
		expect(entriesOf(modules["./entries/blocks.ts"])).toEqual([blocks]);
	});

	test("one chord in two scopes across files is not a conflict", () => {
		expect(conflicts(collectEntries(modules), "mac")).toEqual([]);
	});

	test("the same chord in one scope across two files is a conflict", () => {
		const clash = {
			...modules,
			"./entries/panels.ts": {
				panelEntries: [entry("panel.menu", "Mod-/", ["blocks"])],
			},
		};
		expect(conflicts(collectEntries(clash), "mac")).toEqual([
			{ scope: "blocks", chord: "Meta-/", ids: ["block.menu", "panel.menu"] },
		]);
	});
});

describe("lazyList", () => {
	test("loads once, on first use", () => {
		let loads = 0;
		const list = lazyList(() => {
			loads += 1;
			return [1, 2, 3];
		});
		expect(loads).toBe(0);
		expect(list.length).toBe(3);
		expect(list.map((value) => value * 2)).toEqual([2, 4, 6]);
		expect([...list]).toEqual([1, 2, 3]);
		expect(1 in list).toBe(true);
		expect(loads).toBe(1);
	});

	test("writes reach the loaded list, as a test that adds entries expects", () => {
		const list = lazyList(() => [1, 2]);
		list.push(3);
		expect([...list]).toEqual([1, 2, 3]);
		list.splice(0, 1);
		expect([...list]).toEqual([2, 3]);
		expect(list.length).toBe(2);
	});
});
