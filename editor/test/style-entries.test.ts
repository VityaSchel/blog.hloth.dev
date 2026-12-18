import { describe, expect, test } from "bun:test";
import { blockTurnInto, wrapperTurnInto } from "../src/chrome/turn-into";
import { entryById } from "../src/commands/registry";
import { doc, named, posOf } from "./block-actions-fixture";

describe("style list entries (chrome §6.3)", () => {
	test("all eleven styles, H4 to H6 included, in order", () => {
		expect(blockTurnInto.map(({ key }) => key)).toEqual([
			"paragraph",
			"heading1",
			"heading2",
			"heading3",
			"heading4",
			"heading5",
			"heading6",
			"bulletList",
			"orderedList",
			"blockquote",
			"codeBlock",
		]);
	});

	test("every entry has a registry command with keys", () => {
		for (const entry of blockTurnInto) {
			const command = entryById(entry.command!);
			expect(command?.keys.length, entry.key).toBeGreaterThan(0);
		}
	});

	test("Code block is ⇧⌘E and the headings are ⌥⌘1 to ⌥⌘6", () => {
		const keysOf = (key: string) =>
			entryById(blockTurnInto.find((entry) => entry.key === key)!.command!)!
				.keys[0];
		expect(keysOf("codeBlock")).toBe("Mod-Shift-e");
		expect(keysOf("heading4")).toBe("Mod-Alt-4");
		expect(keysOf("paragraph")).toBe("Mod-Alt-0");
	});

	test("a list wrapper offers the list kinds and Paragraphs", () => {
		const list = doc.nodeAt(posOf(named("list")))!;
		expect(wrapperTurnInto(list).map(({ key }) => key)).toEqual([
			"bulletList",
			"orderedList",
			"paragraphs",
		]);
	});

	test("a quote wrapper offers Quote and Paragraphs", () => {
		const quote = doc.nodeAt(posOf(named("blockquote")))!;
		expect(wrapperTurnInto(quote).map(({ key }) => key)).toEqual([
			"blockquote",
			"paragraphs",
		]);
	});
});
