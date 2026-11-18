import { describe, expect, test } from "bun:test";
import {
	resolveShortcut,
	type Platform,
} from "blog.hloth.dev-shared/src/shortcut-format";
import keyset from "../../shared/test/fixtures/firefox-157-keys.json";
import { codeOf, entryFor, type KeyInput } from "../src/commands/match";
import { conflicts, entriesIn, registry } from "../src/commands/registry";
import { reservedReason, type FirefoxKeyset } from "../src/commands/reserved";
import { keysOn, type CommandEntry } from "../src/commands/types";
import { loadEntryFiles } from "./registry-files";

const PLATFORMS: Platform[] = ["mac", "other"];
const FILES = [
	"blocks.ts",
	"carousel.ts",
	"panels.ts",
	"text.ts",
	"uploads.ts",
];
const BARE_TYPED = new Set(["/", "Shift-/", "Shift-;"]);
const FOREIGN = "ж";

const held = (keys: string, platform: Platform) => {
	const { meta, ctrl, alt } = resolveShortcut(keys, platform);
	return meta || ctrl || alt;
};

const printable = (keys: string, platform: Platform) =>
	resolveShortcut(keys, platform).key.length === 1;

const physicalPress = (keys: string, platform: Platform): KeyInput => {
	const shortcut = resolveShortcut(keys, platform);
	const typed = shortcut.key.length === 1;
	return {
		key: typed ? FOREIGN : shortcut.key,
		code: typed ? (codeOf(shortcut.key) ?? "") : shortcut.key,
		metaKey: shortcut.meta,
		ctrlKey: shortcut.ctrl,
		altKey: shortcut.alt,
		shiftKey: shortcut.shift,
	};
};

const chords = (entries: CommandEntry[], platform: Platform) =>
	entries.flatMap((entry) =>
		keysOn(entry, platform).map((keys) => ({ entry, keys })),
	);

describe("every entries file on its own", () => {
	test("the five Phase D files are the ones on disk", async () => {
		const files = (await loadEntryFiles()).map(({ file }) => file);
		expect(files).toEqual(FILES);
	});

	test.each(FILES)(
		"%s has no chord bound twice within a scope",
		async (file) => {
			const found = (await loadEntryFiles()).find(
				(each) => each.file === file,
			)!;
			for (const platform of PLATFORMS)
				expect([file, platform, conflicts(found.entries, platform)]).toEqual([
					file,
					platform,
					[],
				]);
		},
	);

	test.each(FILES)("%s takes no chord Firefox 157 reserves", async (file) => {
		const found = (await loadEntryFiles()).find((each) => each.file === file)!;
		const blocked = chords(found.entries, "mac")
			.map(({ entry, keys }) => [
				entry.id,
				keys,
				reservedReason(keys, keyset as FirefoxKeyset),
			])
			.filter(([, , reason]) => reason);
		expect(blocked).toEqual([]);
	});
});

describe("chords holding ⌘, ⌥ or ⌃ match by event.code in every scope they list", () => {
	test.each(PLATFORMS)(
		"a non-Latin layout still reaches each entry (%s)",
		(platform) => {
			const missed = chords(registry, platform)
				.filter(({ keys }) => held(keys, platform))
				.flatMap(({ entry, keys }) =>
					entry.when
						.filter(
							(scope) =>
								entryFor(
									physicalPress(keys, platform),
									entriesIn(scope),
									platform,
								)?.id !== entry.id,
						)
						.map((scope) => `${entry.id} ${keys} in ${scope}`),
				);
			expect(missed).toEqual([]);
		},
	);

	test("every printable key under a modifier has a physical code", () => {
		const uncoded = chords(registry, "mac")
			.filter(({ keys }) => held(keys, "mac") && printable(keys, "mac"))
			.filter(({ keys }) => !codeOf(resolveShortcut(keys, "mac").key))
			.map(({ entry, keys }) => `${entry.id} ${keys}`);
		expect(uncoded).toEqual([]);
	});

	test("named keys reach their entry in each scope by event.key", () => {
		const missed = chords(registry, "mac")
			.filter(({ keys }) => !printable(keys, "mac"))
			.flatMap(({ entry, keys }) =>
				entry.when
					.filter(
						(scope) =>
							entryFor(physicalPress(keys, "mac"), entriesIn(scope), "mac")
								?.id !== entry.id,
					)
					.map((scope) => `${entry.id} ${keys} in ${scope}`),
			);
		expect(missed).toEqual([]);
	});

	test("a bare printable chord that runs is only /, ? or :, matched by event.key", () => {
		const bare = chords(registry, "mac")
			.filter(({ keys }) => !held(keys, "mac") && printable(keys, "mac"))
			.filter(({ entry }) => entry.run)
			.map(({ keys }) => keys)
			.filter((keys) => !BARE_TYPED.has(keys));
		expect(bare).toEqual([]);
	});
});
