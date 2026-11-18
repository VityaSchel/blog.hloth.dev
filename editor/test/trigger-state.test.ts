import { describe, expect, test } from "bun:test";
import { closeHistory } from "prosemirror-history";
import { lineEditor, type TriggerEditor } from "./trigger-fixture";

type Kind = {
	name: "slash" | "colon";
	char: string;
	word: string;
	miss: string;
	next: string;
	open: (editor: TriggerEditor) => boolean;
};

const KINDS: Kind[] = [
	{
		name: "slash",
		char: "/",
		word: "he",
		miss: "zzz",
		next: "a",
		open: (editor) => editor.slashOpen() !== null,
	},
	{
		name: "colon",
		char: ":",
		word: "sm",
		miss: "zzz",
		next: "i",
		open: (editor) => editor.emoji() !== null,
	},
];

const typeLater = (editor: TriggerEditor, text: string) => {
	const [first, ...rest] = text;
	editor.view.dispatch(closeHistory(editor.view.state.tr.insertText(first)));
	editor.type(rest.join(""));
};

const insertForeign = (editor: TriggerEditor, text: string, meta: string) => {
	const tr = editor.view.state.tr.insertText(text);
	editor.view.dispatch(
		meta === "adopt"
			? tr.setMeta("addToHistory", false)
			: tr.setMeta("uiEvent", meta),
	);
};

type Row = [string, (editor: TriggerEditor, kind: Kind) => void, boolean];

const ROWS: Row[] = [
	["typing the trigger opens", (editor, { char }) => editor.type(char), true],
	[
		"typing the trigger, a matched query, then erasing back to the trigger reopens",
		(editor, kind) => {
			editor.type(kind.char + kind.word);
			expect(kind.open(editor)).toBe(true);
			editor.backspace(kind.word.length - 1);
			expect(kind.open(editor)).toBe(true);
			editor.backspace();
		},
		true,
	],
	[
		"a missed query erased back to the trigger reopens",
		(editor, { char, miss }) => {
			editor.type(char + miss);
			editor.backspace(miss.length);
		},
		true,
	],
	[
		"a matched query erased back to the trigger while blurred reopens on focus",
		(editor, { char, word }) => {
			editor.type(char + word);
			editor.blur();
			editor.backspace(word.length);
			editor.focus();
		},
		true,
	],
	[
		"a pasted trigger with a query never opens",
		(editor, { char, word }) => editor.paste(char + word),
		false,
	],
	[
		"a pasted path passed through never opens",
		(editor, { char }) => editor.paste(`${char}usr${char}bin`),
		false,
	],
	[
		"arrowing through a pasted trigger never opens",
		(editor, { char, word }) => {
			editor.paste(char + word);
			editor.left(word.length);
			editor.right(word.length);
		},
		false,
	],
	[
		"a dropped trigger never opens",
		(editor, { char }) => insertForeign(editor, char, "drop"),
		false,
	],
	[
		"a trigger adopted from disk never opens",
		(editor, { char }) => insertForeign(editor, char, "adopt"),
		false,
	],
	[
		"redo restoring a typed trigger and query never opens",
		(editor, { char, word }) => {
			editor.type(char + word);
			editor.undo();
			editor.redo();
		},
		false,
	],
	[
		"undo back to a matching query after a miss never opens",
		(editor, { char, word, miss }) => {
			editor.type(char + word);
			typeLater(editor, miss);
			editor.undo();
		},
		false,
	],
	[
		"typing on after a redo opens",
		(editor, { char, word, next }) => {
			editor.type(char + word);
			editor.undo();
			editor.redo();
			editor.type(next);
		},
		true,
	],
	[
		"erasing after a redo opens",
		(editor, { char, word }) => {
			editor.type(char + word);
			editor.undo();
			editor.redo();
			editor.backspace();
		},
		true,
	],
	[
		"a paste into a closed run keeps it closed when focus returns",
		(editor, { char, word }) => {
			editor.type(char);
			editor.blur();
			editor.paste(word);
			editor.focus();
		},
		false,
	],
	[
		"a paste into an open run filters it and keeps it open",
		(editor, { char, word }) => {
			editor.type(char);
			editor.paste(word);
		},
		true,
	],
	[
		"the caret returning to a typed run reopens it",
		(editor, { char, word }) => {
			editor.type(char + word);
			editor.left(word.length + 1);
			editor.right(word.length + 1);
		},
		true,
	],
];

for (const kind of KINDS)
	describe(`trigger-state · the typed flag · ${kind.name}`, () => {
		for (const [name, run, open] of ROWS)
			test(name, () => {
				const editor = lineEditor("go ");
				run(editor, kind);
				expect(kind.open(editor)).toBe(open);
			});
	});
