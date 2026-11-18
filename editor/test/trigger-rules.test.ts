import { describe, expect, test } from "bun:test";
import {
	emojiAccepts,
	longestHit,
	slashAccepts,
} from "../src/plugins/trigger-specs";

const sequence = (accepts: (query: string) => boolean, typed: string) =>
	Array.from(typed, (_char, index) => accepts(typed.slice(0, index + 1)));

describe("trigger query rules", () => {
	test("the longest matching prefix measures how far a query went astray", () => {
		const matches = (query: string) => "heading".startsWith(query);
		expect(longestHit("", matches)).toBe(0);
		expect(longestHit("hea", matches)).toBe(3);
		expect(longestHit("hez", matches)).toBe(2);
		expect(longestHit("zzz", matches)).toBe(0);
	});

	test("slash queries allow two stray characters and spaces only while matching", () => {
		expect(slashAccepts("")).toBe(true);
		expect(sequence(slashAccepts, "heading 1")).toEqual(Array(9).fill(true));
		expect(sequence(slashAccepts, "tzzz")).toEqual([true, true, true, false]);
		expect(sequence(slashAccepts, "zb c")).toEqual([true, true, false, false]);
		expect(slashAccepts(" ")).toBe(false);
		expect(slashAccepts("tz ")).toBe(false);
	});

	test("emoji queries never hold whitespace or inline nodes", () => {
		expect(emojiAccepts("")).toBe(true);
		expect(emojiAccepts("coo")).toBe(true);
		expect(emojiAccepts("q")).toBe(true);
		expect(emojiAccepts("qq")).toBe(false);
		expect(emojiAccepts("co ")).toBe(false);
		expect(emojiAccepts("co￼")).toBe(false);
		expect(sequence(emojiAccepts, "coolz")).toEqual([
			true,
			true,
			true,
			true,
			true,
		]);
		expect(emojiAccepts("coolzz")).toBe(false);
	});
});
