import { describe, expect, test } from "bun:test";
import { undo, undoDepth } from "prosemirror-history";
import {
	draftModule,
	readAlt,
	setup,
	typeBelow,
	writeAlt,
} from "./field-draft-fixture";

const { flushDrafts, liveDrafts, singleLine } = draftModule;

describe("field draft: the R4 invalid value", () => {
	const required = (value: string) => (value ? null : "Add a URL");

	test("Escape on an invalid value commits nothing, keeps it and reports left false", () => {
		const { host, draft } = setup({ validate: required });
		draft.focus();
		draft.input("");
		expect(draft.escape()).toEqual({ left: false });
		expect(host.dispatched).toBe(0);
		expect(draft.value).toBe("");
		expect(draft.error).toBe("Add a URL");
		expect(draft.focused).toBe(true);
	});

	test("Escape on an untouched invalid value leaves without an error", () => {
		const link = (value: string) =>
			value.startsWith("https://") ? null : "Enter a full link";
		const { host, draft } = setup({ validate: link });
		draft.focus();
		expect(draft.escape()).toEqual({ left: true });
		expect(host.dispatched).toBe(0);
		expect(draft.error).toBeNull();
	});

	test("an invalid value is skipped on a pause and shows its error only after blur", () => {
		const { host, time, draft } = setup({ validate: required });
		draft.focus();
		draft.input("");
		time.advance(300);
		expect(host.dispatched).toBe(0);
		expect(draft.error).toBeNull();
		draft.blur();
		expect(draft.error).toBe("Add a URL");
		expect(draft.value).toBe("");
	});

	test("fixing the value clears the error and commits", () => {
		const { host, time, draft } = setup({ validate: required });
		draft.focus();
		draft.input("");
		draft.escape();
		draft.input("https://example.com");
		expect(draft.error).toBeNull();
		time.advance(300);
		expect(readAlt(host)).toBe("https://example.com");
	});

	test("commitOn complete does not commit https://you on a pause, and does on blur", () => {
		const { host, time, draft } = setup({
			commitOn: "complete",
			complete: (value) => /^https?:\/\/[^/]+\.[^/]+/.test(value),
		});
		draft.focus();
		draft.input("https://you");
		time.advance(400);
		expect(host.dispatched).toBe(0);
		draft.input("https://youtube.com");
		time.advance(300);
		expect(readAlt(host)).toBe("https://youtube.com");
		draft.input("https://you");
		draft.blur();
		expect(readAlt(host)).toBe("https://you");
	});
});

describe("field draft: changes from elsewhere", () => {
	test("a change while clean rewrites the field, while dirty it does not", () => {
		const { host, draft, written } = setup();
		draft.focus();
		writeAlt(host, "from disk");
		draft.sync();
		expect(draft.value).toBe("from disk");
		expect(written).toEqual(["from disk"]);
		draft.input("typed");
		writeAlt(host, "again");
		draft.sync();
		expect(draft.value).toBe("typed");
		expect(written).toEqual(["from disk"]);
	});

	test("a change while blurred updates the value", () => {
		const { host, draft } = setup();
		writeAlt(host, "undone");
		draft.sync();
		expect(draft.value).toBe("undone");
	});

	test("a change during a session ends it, so the next commit is a new step", () => {
		const { host, time, draft, depth } = setup();
		draft.focus();
		draft.input("one");
		time.advance(300);
		typeBelow(host, "elsewhere");
		draft.input("one two");
		time.advance(300);
		draft.blur();
		expect(undoDepth(host.state)).toBe(depth + 3);
	});

	test("a sync with no document change keeps typing in one step", () => {
		const { host, time, draft, depth } = setup();
		const original = readAlt(host);
		draft.focus();
		draft.input("a");
		time.advance(300);
		draft.sync();
		draft.input("ab");
		draft.sync();
		time.advance(300);
		draft.blur();
		expect(readAlt(host)).toBe("ab");
		expect(undoDepth(host.state)).toBe(depth + 1);
		undo(host.state, host.dispatch.bind(host));
		expect(readAlt(host)).toBe(original);
	});

	test("its own commit is not taken for a change from elsewhere", () => {
		const { host, time, draft, written } = setup();
		draft.focus();
		draft.input("own");
		time.advance(300);
		draft.input("own more");
		draft.sync();
		expect(draft.value).toBe("own more");
		expect(written).toEqual([]);
		expect(readAlt(host)).toBe("own");
	});
});

describe("field draft: flush points", () => {
	test("flushDrafts commits a pending draft synchronously", () => {
		const { host, time, draft } = setup();
		draft.focus();
		draft.input("saved by ⌘S");
		expect(liveDrafts()).toBe(1);
		flushDrafts();
		expect(readAlt(host)).toBe("saved by ⌘S");
		expect(time.pending()).toBe(0);
		draft.blur();
		expect(liveDrafts()).toBe(0);
	});

	test("dispose flushes and leaves the registry", () => {
		const { host, draft } = setup();
		draft.focus();
		draft.input("closing");
		draft.dispose();
		expect(readAlt(host)).toBe("closing");
		expect(liveDrafts()).toBe(0);
	});

	test("a pasted newline becomes a space", () => {
		expect(singleLine("a cat\non a mat\r\nasleep\r")).toBe(
			"a cat on a mat asleep ",
		);
	});
});
