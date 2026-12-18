import { expect, test } from "bun:test";
import { glyphOffsets } from "$editor/server/remark-glyph-runs";
test("page glyph runs match the editor's glyph marks", () => {
	expect(glyphOffsets("Don't go", "Don’t go")).toEqual([3]);
	expect(glyphOffsets('"a" -- b...', "“a” — b…")).toEqual([0, 2, 4, 7]);
	expect(glyphOffsets("Don’t", "Don’t")).toEqual([]);
	expect(glyphOffsets("a\\~b'", "a~b’")).toEqual([3]);
	expect(glyphOffsets("a &#x62;'", "a b’")).toEqual([]);
});
