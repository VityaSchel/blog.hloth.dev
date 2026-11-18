import { describe, expect, test } from "bun:test";
import { undoDepth } from "prosemirror-history";
import { readAlt, setup, typeBelow, undoAll } from "./field-draft-fixture";

describe("field draft: the Q1 rules", () => {
	test("typing then a 300 ms pause commits once", () => {
		const { host, time, draft } = setup();
		draft.focus();
		draft.input("ab");
		time.advance(299);
		expect(host.dispatched).toBe(0);
		time.advance(1);
		expect(host.dispatched).toBe(1);
		expect(readAlt(host)).toBe("ab");
	});

	test("type, pause, type, pause, Escape keeps the text in one history step", () => {
		const { host, time, draft, depth } = setup();
		draft.focus();
		draft.input("first");
		time.advance(300);
		draft.input("first second");
		time.advance(300);
		expect(draft.escape()).toEqual({ left: true });
		draft.blur();
		expect(readAlt(host)).toBe("first second");
		expect(draft.value).toBe("first second");
		expect(undoDepth(host.state)).toBe(depth + 1);
	});

	test("Escape before the first commit commits once, synchronously", () => {
		const { host, time, draft } = setup();
		draft.focus();
		draft.input("quick");
		expect(draft.escape()).toEqual({ left: true });
		expect(host.dispatched).toBe(1);
		expect(readAlt(host)).toBe("quick");
		time.advance(1000);
		expect(host.dispatched).toBe(1);
	});

	test("three bursts and a blur undo in one step to the value before focus", () => {
		const { host, time, draft, depth } = setup();
		draft.focus();
		for (const value of ["one", "one two", "one two three"]) {
			draft.input(value);
			time.advance(400);
		}
		draft.blur();
		expect(host.dispatched).toBe(3);
		expect(undoDepth(host.state)).toBe(depth + 1);
		expect(undoAll(host)).toBe(true);
		expect(readAlt(host)).toBe("a");
	});

	test("a second focus session is a second history step", () => {
		const { host, time, draft, depth } = setup();
		for (const value of ["one", "two"]) {
			draft.focus();
			draft.input(value);
			time.advance(300);
			draft.blur();
		}
		expect(undoDepth(host.state)).toBe(depth + 2);
		undoAll(host);
		expect(readAlt(host)).toBe("one");
	});

	test("a document edit made right after blur is its own step", () => {
		const { host, time, draft, depth } = setup();
		draft.focus();
		draft.input("alt");
		time.advance(300);
		draft.blur();
		typeBelow(host, "typed");
		expect(undoDepth(host.state)).toBe(depth + 2);
	});
});
