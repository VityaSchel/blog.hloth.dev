import { describe, expect, test } from "bun:test";
import {
	anchorsRange,
	blockRange,
	changedRange,
	expectSplice,
	spliceProblem,
} from "./expect-splice";

const FIXTURE = "# Title\n\nFirst block.\n\nSecond block.\n\nThird block.\n";

describe("expectSplice", () => {
	test("a block range takes in the blank lines around it", () => {
		const range = blockRange(FIXTURE, "Second");
		expect(FIXTURE.slice(range.from, range.to)).toBe("\n\nSecond block.\n\n");
	});

	test("the first and last blocks reach the file edges", () => {
		expect(blockRange(FIXTURE, "# Title").from).toBe(0);
		expect(blockRange(FIXTURE, "Third").to).toBe(FIXTURE.length);
	});

	test("an anchor that is missing or repeated is an error", () => {
		expect(() => blockRange(FIXTURE, "Fourth")).toThrow(/no block holds/);
		expect(() => blockRange(FIXTURE, "block.")).toThrow(/more than one/);
	});

	test("anchors join into one range", () => {
		const range = anchorsRange(FIXTURE, ["First", "Second"]);
		expect(FIXTURE.slice(range.from, range.to)).toBe(
			"\n\nFirst block.\n\nSecond block.\n\n",
		);
	});

	test("the changed range is the bytes between the common prefix and suffix", () => {
		expect(changedRange("abcXdef", "abcYYdef")).toEqual({ from: 3, to: 4 });
		expect(changedRange("abc", "abc")).toEqual({ from: 3, to: 3 });
		expect(changedRange("aaa", "aaaa")).toEqual({ from: 3, to: 3 });
	});

	test("a delete, a duplicate and an edit inside the block pass", () => {
		const range = blockRange(FIXTURE, "Second");
		const deleted = FIXTURE.replace("Second block.\n\n", "");
		const duplicated = FIXTURE.replace(
			"Second block.\n\n",
			"Second block.\n\nSecond block.\n\n",
		);
		const edited = FIXTURE.replace("Second block.", "Second edited block.");
		for (const after of [deleted, duplicated, edited, FIXTURE])
			expect(spliceProblem(FIXTURE, after, range)).toBeNull();
	});

	test("a stray byte in another block fails and names its line", () => {
		const range = blockRange(FIXTURE, "Second");
		const after = FIXTURE.replace(
			"Second block.",
			"Second edited block.",
		).replace("Third block.", "Third block!");
		expect(() => expectSplice(FIXTURE, after, range, "wrong")).toThrow(
			/expectSplice \(wrong\): .*line 7/,
		);
		const early = FIXTURE.replace("First", "Frist");
		expect(spliceProblem(FIXTURE, early, range)).toMatch(/line 3/);
	});
});
