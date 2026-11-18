import { afterEach, describe, expect, spyOn, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, undo } from "prosemirror-history";
import { schema } from "../src/mdx-doc/schema";
import { insertRow, type BlockRow } from "../src/chrome/insert-run";
import { allInsertables } from "../src/chrome/insertables";
import { paragraph, typeText } from "./doc-fixture";
import { emojiTrigger } from "../src/plugins/emoji-trigger";
import { editorInputRules } from "../src/plugins/input-rules";
import { chromeRequests } from "../src/plugins/chrome";
import { joinQuery, triggerRun } from "../src/plugins/trigger-state";

const views: EditorView[] = [];
afterEach(() => views.splice(0).forEach((view) => view.destroy()));

const mount = () => {
	const doc = schema.nodes.doc.create(null, [
		paragraph("Intro"),
		paragraph("Last"),
	]);
	const state = EditorState.create({ doc, plugins: [history()] });
	const view = new EditorView(document.createElement("div"), { state });
	views.push(view);
	return view;
};

const typeAt = (view: EditorView, pos: number, text: string, time: number) => {
	const tr = view.state.tr.insertText(text, pos);
	tr.setSelection(TextSelection.create(tr.doc, pos + text.length));
	view.dispatch(tr.setTime(time));
};

const row = (id: string) =>
	allInsertables.find((entry) => entry.id === id) as BlockRow;

describe("a slash insert and its query undo together", () => {
	test.each([
		["typed just before ↵", 100],
		["↵ pressed seconds after the query", 5_000],
	])("%s", (_, pause) => {
		const view = mount();
		const before = view.state.doc;
		const end = before.child(0).nodeSize - 1;
		const typed = Date.now() - pause - 400;
		typeAt(view, end, " /", typed);
		typeAt(view, end + 2, "d", typed + 200);
		typeAt(view, end + 3, "i", typed + 400);
		const slash = { from: end + 1, to: end + 4 };
		expect(view.state.doc.textBetween(slash.from, slash.to)).toBe("/di");
		expect(insertRow(view, row("divider"), { pos: 0, slash })).not.toBeNull();
		expect(view.state.doc.textContent).not.toContain("/di");
		undo(view.state, view.dispatch);
		expect(view.state.doc.eq(before)).toBe(true);
	});

	test("the next edit after the insert is its own undo step", () => {
		const view = mount();
		const end = view.state.doc.child(0).nodeSize - 1;
		typeAt(view, end, " /di", Date.now() - 2_000);
		insertRow(view, row("divider"), {
			pos: 0,
			slash: { from: end + 1, to: end + 4 },
		});
		const inserted = view.state.doc;
		typeAt(view, view.state.doc.content.size - 1, "!", Date.now());
		undo(view.state, view.dispatch);
		expect(view.state.doc.eq(inserted)).toBe(true);
	});
});

describe("a slow slash query joins the step of its /", () => {
	const mountTyping = () => {
		const doc = schema.nodes.doc.create(null, [paragraph("Intro")]);
		const state = EditorState.create({
			doc,
			selection: TextSelection.create(doc, 6),
			plugins: [
				emojiTrigger(() => ({ update: () => undefined, destroy: () => {} })),
				history(),
				editorInputRules(),
				chromeRequests(),
			],
		});
		const view: EditorView = new EditorView(document.createElement("div"), {
			state,
			dispatchTransaction: (tr) =>
				view.updateState(view.state.apply(joinQuery(view.state, tr))),
		});
		views.push(view);
		return view;
	};

	test("seconds between the keys of /di still undo in one step", () => {
		let now = 1_000_000;
		const clock = spyOn(Date, "now").mockImplementation(() => now);
		try {
			const view = mountTyping();
			const before = view.state.doc;
			for (const key of [" /", "d", "i"]) {
				typeText(view, key);
				now += 2_000;
			}
			expect(triggerRun(view.state, "slash")?.mode).toBe("open");
			const head = view.state.selection.head;
			const slash = { from: head - 3, to: head };
			expect(view.state.doc.textBetween(slash.from, slash.to)).toBe("/di");
			expect(insertRow(view, row("divider"), { pos: 0, slash })).not.toBeNull();
			undo(view.state, view.dispatch);
			expect(view.state.doc.eq(before)).toBe(true);
			typeText(view, "x");
			now += 2_000;
			typeText(view, "y");
			undo(view.state, view.dispatch);
			expect(view.state.doc.textContent).toBe("Introx");
		} finally {
			clock.mockRestore();
		}
	});
});
