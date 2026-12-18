import { describe, expect, test } from "bun:test";
import {
	codeOf,
	entryFor,
	matchesShortcut,
	type KeyInput,
} from "../src/commands/match";
import { registry } from "../src/commands/registry";

const press = (
	init: Partial<KeyInput> & Pick<KeyInput, "key" | "code">,
): KeyInput => ({
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	shiftKey: false,
	...init,
});

describe("chords with ⌘, ⌥ or ⌃ match by physical key", () => {
	test("Russian layout: е on KeyT with ⌃⌘ is ⌃⌘T", () => {
		const event = press({
			key: "е",
			code: "KeyT",
			ctrlKey: true,
			metaKey: true,
		});
		expect(matchesShortcut(event, "Ctrl-Mod-t", "mac")).toBe(true);
		expect(matchesShortcut(event, "Mod-t", "mac")).toBe(false);
		expect(matchesShortcut(event, "Ctrl-Mod-j", "mac")).toBe(false);
	});

	test("⌥ held: ™ on Digit2 with ⌥⌘ is ⌥⌘2", () => {
		const event = press({
			key: "™",
			code: "Digit2",
			altKey: true,
			metaKey: true,
		});
		expect(matchesShortcut(event, "Mod-Alt-2", "mac")).toBe(true);
		expect(matchesShortcut(event, "Mod-Alt-3", "mac")).toBe(false);
		expect(entryFor(event, registry, "mac")?.id).toBe("style.heading2");
	});

	test("Russian layout: ⇧⌘E arrives as У and still makes a code block", () => {
		const event = press({
			key: "У",
			code: "KeyE",
			shiftKey: true,
			metaKey: true,
		});
		expect(entryFor(event, registry, "mac")?.id).toBe("style.codeBlock");
	});

	test("ABC layout: ⇧⌘X arrives as x and matches strikethrough", () => {
		const event = press({
			key: "x",
			code: "KeyX",
			shiftKey: true,
			metaKey: true,
		});
		expect(entryFor(event, registry, "mac")?.id).toBe("mark.strikethrough");
		expect(
			matchesShortcut({ ...event, shiftKey: false }, "Mod-Shift-x", "mac"),
		).toBe(false);
	});

	test("modifiers must match exactly", () => {
		const base = press({ key: "b", code: "KeyB", metaKey: true });
		expect(matchesShortcut(base, "Mod-b", "mac")).toBe(true);
		expect(matchesShortcut({ ...base, altKey: true }, "Mod-b", "mac")).toBe(
			false,
		);
		expect(matchesShortcut({ ...base, ctrlKey: true }, "Mod-b", "mac")).toBe(
			false,
		);
		expect(matchesShortcut(base, "Mod-b", "other")).toBe(false);
		expect(
			matchesShortcut(
				{ ...base, metaKey: false, ctrlKey: true },
				"Mod-b",
				"other",
			),
		).toBe(true);
	});

	test("named keys match by key, digits and punctuation by code", () => {
		expect(
			matchesShortcut(
				press({
					key: "ArrowUp",
					code: "ArrowUp",
					metaKey: true,
					shiftKey: true,
				}),
				"Mod-Shift-ArrowUp",
				"mac",
			),
		).toBe(true);
		expect(
			matchesShortcut(
				press({ key: "÷", code: "Slash", metaKey: true, altKey: true }),
				"Mod-Alt-/",
				"mac",
			),
		).toBe(true);
		expect(
			matchesShortcut(
				press({ key: "F10", code: "F10", altKey: true }),
				"Alt-F10",
				"mac",
			),
		).toBe(true);
		expect(codeOf("7")).toBe("Digit7");
		expect(codeOf("\\")).toBe("Backslash");
		expect(codeOf("k")).toBe("KeyK");
	});
});

describe("bare printable commands match by key", () => {
	test("Russian PC layout: ? on Digit7 with ⇧ is ⇧/", () => {
		const event = press({ key: "?", code: "Digit7", shiftKey: true });
		expect(matchesShortcut(event, "Shift-/", "mac")).toBe(true);
		expect(matchesShortcut(event, "/", "mac")).toBe(false);
	});

	test("ABC layout: ? on Slash with ⇧ is ⇧/, and / is /", () => {
		expect(
			matchesShortcut(
				press({ key: "?", code: "Slash", shiftKey: true }),
				"Shift-/",
				"mac",
			),
		).toBe(true);
		expect(
			matchesShortcut(press({ key: "/", code: "Slash" }), "/", "mac"),
		).toBe(true);
	});

	test("Russian PC layout: / typed with ⇧ on Backslash is /", () => {
		expect(
			matchesShortcut(
				press({ key: "/", code: "Backslash", shiftKey: true }),
				"/",
				"mac",
			),
		).toBe(true);
	});

	test("Russian PC layout: . on the Slash key is not /", () => {
		expect(
			matchesShortcut(press({ key: ".", code: "Slash" }), "/", "mac"),
		).toBe(false);
	});

	test("a held ⌘ stops a bare command", () => {
		expect(
			matchesShortcut(
				press({ key: "/", code: "Slash", metaKey: true }),
				"/",
				"mac",
			),
		).toBe(false);
	});
});
