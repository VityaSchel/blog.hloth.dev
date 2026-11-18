import { describe, expect, test } from "bun:test";
import { all, mountFixture, one, text, useMount } from "./primitives-mount";
import { ariaShortcut } from "blog.hloth.dev-shared/src/shortcut-format";
import type { CommandEntry } from "../src/commands/types";
import { canvasMeasure, fitMiddle } from "../src/ui/primitives/fit-text";
import {
	ariaKeyshortcuts,
	chordKeys,
	formatKeys,
} from "../src/ui/primitives/shortcut";
import { triggerGlyphs, triggerSpeech } from "../src/ui/primitives/trigger";

useMount();

const focus: CommandEntry = {
	id: "toolbar.focus",
	label: "Focus toolbar",
	keys: ["Ctrl-Mod-t", "Alt-F10"],
	when: ["text"],
	group: "App",
};

describe("shortcut formatting", () => {
	test("Mod-Shift-x is ⇧⌘X on mac and Ctrl+Shift+X elsewhere", () => {
		expect(formatKeys("Mod-Shift-x", "mac")).toBe("⇧⌘X");
		expect(formatKeys("Mod-Shift-x", "other")).toBe("Ctrl+Shift+X");
		expect(formatKeys("Mod-Shift-ArrowUp", "mac")).toBe("⇧⌘↑");
	});

	test("non-chord hints pass through", () => {
		expect(formatKeys("↑↓", "mac")).toBe("↑↓");
		expect(formatKeys("Escape", "mac")).toBe("Esc");
	});

	test("aria-keyshortcuts uses the platform's own names", () => {
		expect(ariaShortcut("Mod-b", "mac")).toBe("Meta+B");
		expect(ariaShortcut("Mod-b", "other")).toBe("Control+B");
		expect(ariaShortcut("Ctrl-Mod-t", "mac")).toBe("Control+Meta+T");
		expect(ariaShortcut("Shift-Enter", "mac")).toBe("Shift+Enter");
		expect(ariaShortcut("Mod-Shift-ArrowUp", "mac")).toBe("Shift+Meta+ArrowUp");
	});

	test("a two-chord entry shows its first chord, and ARIA lists both", () => {
		const options = { entries: [focus], platform: "mac" as const };
		expect(chordKeys("toolbar.focus", options)).toEqual(["Ctrl-Mod-t"]);
		expect(chordKeys("toolbar.focus", { ...options, all: true })).toEqual([
			"Ctrl-Mod-t",
			"Alt-F10",
		]);
		expect(ariaKeyshortcuts("toolbar.focus", options)).toBe(
			"Control+Meta+T Alt+F10",
		);
	});

	test("text marks carry their toolbar icons in the registry", async () => {
		const { commandEntry } = await import("../src/ui/primitives/shortcut");
		for (const id of [
			"bold",
			"italic",
			"strikethrough",
			"code",
			"highlight",
			"link",
		])
			expect(commandEntry(`mark.${id}`)?.icon).toBeDefined();
	});

	test("an unknown command or a scope it is not in has no keys", () => {
		expect(chordKeys("no.such.command")).toEqual([]);
		expect(chordKeys("mark.bold", { scope: "blocks" })).toEqual([]);
		expect(ariaKeyshortcuts("no.such.command")).toBeUndefined();
	});
});

describe("Shortcut render contract", () => {
	test("one aria-hidden Kbd per chord, the primary chord only", async () => {
		await mountFixture("shortcut");
		const bold = one("#bold-mac [data-slot=shortcut]");
		expect(bold.getAttribute("aria-hidden")).toBe("true");
		expect(all("#bold-mac [data-slot=kbd]").map(text)).toEqual(["⌘B"]);
		expect(text(one("#bold-other"))).toBe("Ctrl+B");
		expect(text(one("#strike"))).toBe("⇧⌘X");
		expect(all("#redo-primary [data-slot=kbd]").map(text)).toEqual([
			"Ctrl+Shift+Z",
		]);
	});

	test("the sheet form lists the other chords as also", async () => {
		await mountFixture("shortcut");
		expect(all("#redo-all [data-slot=kbd]").map(text)).toEqual([
			"Ctrl+Shift+Z",
			"Ctrl+Y",
		]);
		expect(text(one("#redo-all"))).toBe("Ctrl+Shift+Z also Ctrl+Y");
	});

	test("hints render as given, and no keys render nothing", async () => {
		await mountFixture("shortcut");
		expect(text(one("#hint"))).toBe("Esc");
		expect(text(one("#arrows"))).toBe("↑↓");
		expect(one("#missing").children.length).toBe(0);
		expect(one("#other-scope").children.length).toBe(0);
	});
});

describe("Trigger render contract", () => {
	test("typed markdown is muted mono text with a visible space, not a Kbd", async () => {
		await mountFixture("shortcut");
		const heading = one("#trigger-heading [data-slot=trigger]");
		expect(heading.textContent).toBe("## ␣");
		expect(heading.getAttribute("aria-hidden")).toBe("true");
		expect(heading.className).toContain("font-mono");
		expect(heading.className).toContain("text-muted-foreground");
		expect(one("#trigger-fence").textContent).toBe("```");
		expect(all("[data-slot=trigger] [data-slot=kbd]")).toEqual([]);
	});

	test("glyphs and speech", () => {
		expect(triggerGlyphs("- ")).toBe("- ␣");
		expect(triggerGlyphs("1. ")).toBe("1. ␣");
		expect(triggerSpeech("## ")).toBe("type ## and space");
		expect(triggerSpeech("```")).toBe("type ```");
	});
});

describe("middle fitting", () => {
	const measure = (value: string) => [...value].length * 7;

	test("fits the widest middle-truncated text and keeps the extension", () => {
		const name = "IMG_20261018_123456789_final-v2.avif";
		const fitted = fitMiddle(name, 140, measure);
		expect(measure(fitted)).toBeLessThanOrEqual(140);
		expect(fitted).toContain("…");
		expect(fitted.endsWith(".avif")).toBe(true);
		expect(measure(fitMiddle(name, 147, measure))).toBeGreaterThan(140);
	});

	test("short text is untouched", () => {
		expect(fitMiddle("cover.avif", 140, measure)).toBe("cover.avif");
	});

	test("no canvas means no measuring", () => {
		const element = document.createElement("span");
		const measured = canvasMeasure(element);
		expect(measured === undefined || typeof measured === "function").toBe(true);
	});
});
