import { describe, expect, test } from "bun:test";
import { history, undo, undoDepth } from "prosemirror-history";
import { EditorState, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { draftModule, fakeClock } from "./field-draft-fixture";
import { jsxAttributes, withAttribute } from "../src/mdx-doc/attributes";
import { commitAttributes } from "../src/chrome/mark-anchor";
import { createBaseline, serializeDoc } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import { textOf } from "../src/mdx-doc/text-attribute";
import { namedAttribute } from "../src/ui/inspector/inspector-values";
import { textSession } from "../src/ui/inspector/fields/text-session";
import { byName, find, loaded } from "./doc-fixture";

const IMPORT = 'import a from "./a.avif";\n\nOne.\n\n';
const PLAIN = `${IMPORT}<Image src={a} alt="First line" background forceAlt />\n`;
const LAYOUT = `${IMPORT}<Image\n\tsrc={a}\n\talt={\n\t\t'It\\'s "one"\\ntwo'\n\t}\n\tbackground\n\tforceAlt\n/>\n`;

const field = (source: string) => {
	const { baseline, doc } = loaded(source);
	const pos = find(doc, byName("image"));
	const host = {
		state: EditorState.create({ doc, plugins: [history()] }),
		dispatch(tr: Transaction) {
			host.state = host.state.apply(tr);
		},
	};
	const attributes = () => jsxAttributes(host.state.doc.nodeAt(pos)!);
	const current = () => namedAttribute(attributes(), "alt");
	const session = textSession(current, () => true);
	const time = fakeClock();
	const draft = draftModule.createFieldDraft({
		read: () => textOf(current()) ?? "",
		commit: (value, target) =>
			commitAttributes(
				(target ?? host) as EditorView,
				{ pos },
				withAttribute(attributes(), "alt", session.input(value)),
			),
		history: () => host,
		clock: time.clock,
	});
	const type = (...bursts: string[]) => {
		session.open();
		draft.focus();
		for (const burst of bursts) {
			draft.input(burst);
			time.advance(400);
		}
		draft.blur();
		session.close();
	};
	let saved = baseline;
	const bytes = () => serializeDoc(host.state.doc, saved);
	const save = () => {
		const out = serializeLineage(
			{
				doc: host.state.doc,
				frontmatter: null,
				declarations: saved.declarations,
			},
			saved,
		);
		saved = createBaseline(out.source, out.lineage);
		return out.source;
	};
	const undoOnce = () => undo(host.state, host.dispatch);
	return { host, draft, type, bytes, save, undoOnce };
};

describe("⌘Z after a multi-line alt edit", () => {
	test("two lines typed in bursts undo in one step to the plain alt", () => {
		const { host, type, bytes, undoOnce } = field(PLAIN);
		const depth = undoDepth(host.state);
		type("First line\n", "First line\nSecond", "First line\nSecond line");
		expect(bytes()).toBe(
			`${IMPORT}<Image src={a} alt={"First line\\nSecond line"} background forceAlt />\n`,
		);
		expect(undoDepth(host.state)).toBe(depth + 1);
		expect(undoOnce()).toBe(true);
		expect(bytes()).toBe(PLAIN);
	});

	test("one ⌘Z after a save restores the exact bytes", () => {
		const { type, save, bytes, undoOnce } = field(PLAIN);
		type("First line\nSecond line");
		expect(save()).toContain('alt={"First line\\nSecond line"}');
		undoOnce();
		expect(bytes()).toBe(PLAIN);
	});

	test("the multi-line layout keeps its tabs and comes back after a save", () => {
		const { type, save, bytes, undoOnce } = field(LAYOUT);
		type('It\'s "one"\ntwo\nthree');
		const written = save();
		expect(written).toBe(LAYOUT.replace("\\ntwo'", "\\ntwo\\nthree'"));
		undoOnce();
		expect(bytes()).toBe(LAYOUT);
	});
});
