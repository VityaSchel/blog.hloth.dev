import { describe, expect, test } from "bun:test";
import { lineEditor, type TriggerEditor } from "./trigger-fixture";
import { triggerSpecs, type TriggerName } from "../src/plugins/trigger-specs";
import { filterInsertables, fuzzyOnly } from "../src/chrome/palette";

type Expect = {
	open: boolean;
	kind?: "slash" | "colon";
	query?: string;
	results?: number;
	dismissed?: boolean;
};

const ERASE = "⌫";
const ESCAPE = "⎋";
const SPACE = "␣";

const press = (editor: TriggerEditor, key: string, name: TriggerName) => {
	if (key === ERASE) editor.backspace();
	else if (key === ESCAPE) editor.dismiss(name);
	else editor.type(key === SPACE ? " " : key);
};

const play = (keys: string, name: TriggerName = "slash") => {
	const editor = lineEditor("go ");
	for (const key of keys) press(editor, key, name);
	return editor;
};

const observe = (editor: TriggerEditor) => {
	const { doc, selection } = editor.view.state;
	const slash = editor.slashOpen();
	const emoji = editor.emoji();
	const at = slash ?? emoji?.colon;
	const query = at === undefined ? "" : doc.textBetween(at + 1, selection.head);
	return {
		open: slash !== null || emoji !== null,
		kind: emoji ? "colon" : "slash",
		query,
		results: filterInsertables(query).length,
		dismissed:
			editor.mode("slash") === "dismissed" ||
			editor.mode("emoji") === "dismissed",
	};
};

const TABLE: [string, Expect][] = [
	["/tax", { open: true, query: "tax" }],
	["/taxz", { open: true, query: "taxz", results: 0 }],
	["/taxzz", { open: false }],
	["/taxz⌫⌫⌫⌫", { open: true, query: "" }],
	["/tax␣", { open: false }],
	["/tax⎋", { open: false, dismissed: true }],
	["/tax⎋x", { open: false, dismissed: true }],
	["/tax⎋⌫", { open: true, query: "ta" }],
	["/tax⎋⌫x", { open: true, query: "tax" }],
	["word/", { open: false }],
	["https:/", { open: false }],
	[":sm", { open: true, kind: "colon", query: "sm" }],
	["12:30", { open: false }],
];

const check = (keys: string, expected: Expect) => {
	const name = keys.includes(":") ? "emoji" : "slash";
	expect(observe(play(keys, name))).toMatchObject(expected);
};

describe("trigger table (01 §7.2)", () => {
	for (const [keys, expected] of TABLE)
		test(`${keys} → ${expected.open ? "open" : "closed"}`, () =>
			check(keys, expected));
});

const seeded = (seed: number) => () => {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return seed / 2147483648;
};

const ruleAt = (editor: TriggerEditor, name: TriggerName) => {
	const { state } = editor.view;
	const spec = triggerSpecs[name];
	const head = state.selection.head;
	for (let at = head - 1; at >= 1; at -= 1)
		if (
			state.doc.textBetween(at, at + 1) === spec.char &&
			spec.allowed(state, at) &&
			spec.accepts(state.doc.textBetween(at + 1, head))
		)
			return at;
	return null;
};

const expectedAt = (
	editor: TriggerEditor,
	name: TriggerName,
	openBefore: number | null,
) => {
	const at = ruleAt(editor, name);
	if (at === null || name === "emoji" || openBefore === at) return at;
	const query = editor.view.state.doc.textBetween(
		at + 1,
		editor.view.state.selection.head,
	);
	return fuzzyOnly(query) ? null : at;
};

const WALKS = 1000;
const STEPS = 12;

const ALPHABETS: Record<TriggerName, string[]> = {
	slash: [..."//tablehxz␣", ERASE, ERASE, ERASE],
	emoji: [..."::smilexz␣", ERASE, ERASE, ERASE],
};

const openAt = (editor: TriggerEditor, name: TriggerName) =>
	name === "slash" ? editor.slashOpen() : (editor.emoji()?.colon ?? null);

const walk = (name: TriggerName, alphabet: string[], seed: number) => {
	const next = seeded(seed);
	const failures: string[] = [];
	for (let run = 0; run < WALKS && failures.length < 5; run += 1) {
		const editor = lineEditor("go ");
		let keys = "";
		let open: number | null = null;
		for (let step = 0; step < STEPS; step += 1) {
			const key = alphabet[Math.floor(next() * alphabet.length)];
			keys += key;
			press(editor, key, name);
			const expected = expectedAt(editor, name, open);
			open = openAt(editor, name);
			if (open === expected) continue;
			failures.push(`${keys} → "${editor.text()}"`);
			break;
		}
	}
	return failures;
};

describe("trigger walk · open iff the rule holds, fuzzy-only never opens a closed run", () => {
	for (const name of ["slash", "emoji"] as const)
		test(`${WALKS} seeded ${name} walks`, () => {
			expect(walk(name, ALPHABETS[name], 7)).toEqual([]);
		});
});
