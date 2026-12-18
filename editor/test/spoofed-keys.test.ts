import "./dom";
import { describe, expect, test } from "bun:test";
import type { EditorView } from "prosemirror-view";
import {
	codeFromKey,
	keyOfCode,
	physicalCode,
} from "../src/commands/key-codes";
import { matchesShortcut, type KeyInput } from "../src/commands/match";
import { restoredKey, spoofedKeys } from "../src/plugins/spoofed-keys";

const blanked = (
	init: Partial<KeyInput> & Pick<KeyInput, "key">,
): KeyInput => ({
	code: "",
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	shiftKey: false,
	...init,
});

const keydown = (init: KeyboardEventInit) =>
	new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });

describe("a blanked physical key is recovered from the typed character", () => {
	test("LibreWolf's ⌥⌘2 (™, empty code, keyCode 0) is ⌥⌘2", () => {
		const event = blanked({ key: "™", altKey: true, metaKey: true });
		expect(matchesShortcut(event, "Mod-Alt-2", "mac")).toBe(true);
		expect(matchesShortcut(event, "Mod-Alt-3", "mac")).toBe(false);
	});

	test("every heading chord ⌥⌘1 to ⌥⌘6 is recovered", () => {
		const typed = ["¡", "™", "£", "¢", "∞", "§"];
		typed.forEach((key, index) => {
			const event = blanked({ key, altKey: true, metaKey: true });
			expect(matchesShortcut(event, `Mod-Alt-${index + 1}`, "mac")).toBe(true);
		});
	});

	test("Russian layout with a blanked code: ф with ⌘ is ⌘A", () => {
		const event = blanked({ key: "ф", metaKey: true });
		expect(matchesShortcut(event, "Mod-a", "mac")).toBe(true);
	});

	test("a real physical code still wins over the character", () => {
		expect(physicalCode({ key: "™", code: "Digit3" })).toBe("Digit3");
		expect(physicalCode({ key: "™", code: "" })).toBe("Digit2");
		expect(physicalCode({ key: "™", code: "Unidentified" })).toBe("Digit2");
	});

	test("characters map to their US physical keys", () => {
		expect(codeFromKey("a")).toBe("KeyA");
		expect(codeFromKey("A")).toBe("KeyA");
		expect(codeFromKey("7")).toBe("Digit7");
		expect(codeFromKey("@")).toBe("Digit2");
		expect(codeFromKey("?")).toBe("Slash");
		expect(codeFromKey("ё")).toBe("Backquote");
		expect(codeFromKey("Ю")).toBe("Period");
		expect(codeFromKey("Dead")).toBeUndefined();
		expect(codeFromKey("Enter")).toBeUndefined();
		expect(keyOfCode("Digit2")).toBe("2");
		expect(keyOfCode("KeyZ")).toBe("z");
		expect(keyOfCode("Slash")).toBe("/");
	});
});

describe("ProseMirror keymaps see the recovered key", () => {
	const fakeView = {} as EditorView;

	test("restoredKey rewrites key, code and keyCode, and keeps the rest", () => {
		const event = keydown({ key: "™", code: "", altKey: true, metaKey: true });
		const restored = restoredKey(event)!;
		expect(restored.key).toBe("2");
		expect(restored.code).toBe("Digit2");
		expect(restored.keyCode).toBe(50);
		expect(restored.altKey).toBe(true);
		expect(restored.metaKey).toBe(true);
		restored.preventDefault();
		expect(event.defaultPrevented).toBe(true);
	});

	test("restoredKey leaves real codes and unmodified typing alone", () => {
		expect(
			restoredKey(
				keydown({ key: "™", code: "Digit2", altKey: true, metaKey: true }),
			),
		).toBeNull();
		expect(restoredKey(keydown({ key: "ф", code: "" }))).toBeNull();
		expect(
			restoredKey(keydown({ key: "Dead", code: "", altKey: true })),
		).toBeNull();
	});

	test("a blanked ⌥⌘2 runs the Meta-Alt-2 binding", () => {
		let ran = 0;
		const plugin = spoofedKeys({
			"Meta-Alt-2": () => {
				ran++;
				return true;
			},
		});
		const handle = plugin.props.handleKeyDown!.bind(plugin);
		const blankedEvent = keydown({
			key: "™",
			code: "",
			altKey: true,
			metaKey: true,
		});
		expect(handle(fakeView, blankedEvent)).toBe(true);
		expect(ran).toBe(1);
		const realEvent = keydown({
			key: "™",
			code: "Digit2",
			altKey: true,
			metaKey: true,
		});
		expect(handle(fakeView, realEvent)).toBe(false);
		expect(ran).toBe(1);
	});

	test("a blanked ⇧⌘Z reaches a Shift-Meta-z binding", () => {
		let ran = 0;
		const plugin = spoofedKeys({
			"Shift-Meta-z": () => {
				ran++;
				return true;
			},
		});
		const handle = plugin.props.handleKeyDown!.bind(plugin);
		expect(
			handle(
				fakeView,
				keydown({ key: "Я", code: "", shiftKey: true, metaKey: true }),
			),
		).toBe(true);
		expect(ran).toBe(1);
	});
});
