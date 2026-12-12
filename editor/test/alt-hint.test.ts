import { expect, test } from "bun:test";
import { altHint, itemAltHint } from "../src/ui/inspector/fields/alt-hint";
import { formatKeys } from "../src/ui/primitives/shortcut";

const commit = formatKeys("Mod-Enter");

test("the alt hints say ↵ adds a line and name the commit chord", () => {
	expect(altHint("Describe it.")).toBe(
		`Describe it. ↵ adds a line, ${commit} moves on.`,
	);
	expect(itemAltHint(0, "Describe it.", false)).toBe(
		`Describe it. ↵ adds a line, ${commit} goes to the next item.`,
	);
	expect(itemAltHint(2, "Describe it.", false)).toBe(
		`2 more without alt. ${commit} goes to the next item.`,
	);
	expect(["⌘↵", "Ctrl+Enter"]).toContain(commit);
});

test("the last item's alt hint promises no next item", () => {
	expect(itemAltHint(0, "Describe it.", true)).toBe(
		"Describe it. ↵ adds a line.",
	);
	expect(itemAltHint(2, "Describe it.", true)).toBe("2 more without alt.");
	expect(itemAltHint(1, undefined, true)).not.toContain(commit);
});
