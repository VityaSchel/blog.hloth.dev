import { describe, expect, test } from "bun:test";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
	canRunEntry,
	matchesEntry,
	requireEntry,
	runEntry,
	runKeyIn,
} from "../src/commands/run";
import type { CommandEntry } from "../src/commands/types";
import { caretState, docOf } from "./doc-fixture";

const calls: string[] = [];

const command =
	(name: string, applies = true): Command =>
	(_state, dispatch, view) => {
		if (!applies) return false;
		if (dispatch) calls.push(`${name}${view ? " with view" : ""}`);
		return true;
	};

const entries: CommandEntry[] = [
	{
		id: "carousel.split",
		label: "Split into images",
		keys: ["Mod-Shift-s"],
		when: ["carousel-list"],
		group: "Carousel",
		run: command("split"),
	},
	{
		id: "carousel.rowMenu",
		label: "Row menu",
		keys: ["Mod-/"],
		when: ["carousel-list"],
		group: "Carousel",
		run: command("menu"),
		enabled: (state) => state.doc.childCount > 5,
	},
	{
		id: "upload.retry",
		label: "Retry",
		keys: ["Enter"],
		when: ["upload-card"],
		group: "Uploads",
		run: command("retry", false),
	},
	{
		id: "help.only",
		label: "Shown only",
		keys: ["Mod-Alt-/"],
		when: ["text"],
		group: "App",
	},
];

const state = (): EditorState => caretState(docOf("hello\n"), 1);
const view = () =>
	({ state: state(), dispatch: () => {} }) as unknown as EditorView;

const key = (init: Partial<KeyboardEvent>) => {
	let prevented = false;
	return {
		event: {
			key: "",
			code: "",
			metaKey: false,
			ctrlKey: false,
			altKey: false,
			shiftKey: false,
			preventDefault: () => (prevented = true),
			...init,
		},
		prevented: () => prevented,
	};
};

describe("running an entry by id from UI code", () => {
	test("runEntry runs the command with the view, as a FormList row would", () => {
		calls.length = 0;
		expect(runEntry("carousel.split", view(), entries)).toBe(true);
		expect(calls).toEqual(["split with view"]);
	});

	test("an entry whose enabled() is false, or whose command does not apply, does not run", () => {
		calls.length = 0;
		expect(runEntry("carousel.rowMenu", view(), entries)).toBe(false);
		expect(runEntry("upload.retry", view(), entries)).toBe(false);
		expect(runEntry("help.only", view(), entries)).toBe(false);
		expect(calls).toEqual([]);
	});

	test("canRunEntry is a dry run for disabled rows", () => {
		calls.length = 0;
		expect(canRunEntry("carousel.split", state(), entries)).toBe(true);
		expect(canRunEntry("carousel.rowMenu", state(), entries)).toBe(false);
		expect(calls).toEqual([]);
	});

	test("an unknown id is a programming error", () => {
		expect(() => requireEntry("carousel.nope", entries)).toThrow(
			'No command with the id "carousel.nope"',
		);
		expect(() => runEntry("carousel.nope", view(), entries)).toThrow();
	});
});

describe("keys by scope", () => {
	test("matchesEntry matches by physical key on the Russian layout", () => {
		const { event } = key({ key: ".", code: "Slash", metaKey: true });
		expect(matchesEntry(event, "carousel.rowMenu", "mac", entries)).toBe(true);
		expect(matchesEntry(event, "carousel.split", "mac", entries)).toBe(false);
	});

	test("runKeyIn runs only entries of the given scope and prevents default when it ran", () => {
		calls.length = 0;
		const split = key({
			key: "ы",
			code: "KeyS",
			metaKey: true,
			shiftKey: true,
		});
		expect(runKeyIn("text", split.event, view(), "mac", entries)).toBe(false);
		expect(split.prevented()).toBe(false);
		expect(runKeyIn("carousel-list", split.event, view(), "mac", entries)).toBe(
			true,
		);
		expect(split.prevented()).toBe(true);
		expect(calls).toEqual(["split with view"]);
	});

	test("a matched entry that does not apply leaves the key alone", () => {
		const retry = key({ key: "Enter", code: "Enter" });
		expect(runKeyIn("upload-card", retry.event, view(), "mac", entries)).toBe(
			false,
		);
		expect(retry.prevented()).toBe(false);
	});
});
