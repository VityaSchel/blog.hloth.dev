import { describe, expect, test } from "bun:test";
import { joinBackward, splitBlock } from "prosemirror-commands";
import { history, undo } from "prosemirror-history";
import { EditorState, TextSelection } from "prosemirror-state";
import { nodeHash } from "../src/mdx-doc/hash";
import { createBaseline, serializeDoc } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import { byText, find, loaded, run, textPos } from "./doc-fixture";

const A = "i feel like a kitty, waiting for a kind person to pick me up";
const B =
	"[https://www.instagram.com/blu\\_the\\_blep/](https://www.instagram.com/blu_the_blep/) I love her so much \\<333";

const joinThenUndo = (source: string) => {
	const { baseline, doc } = loaded(source);
	const start = find(doc, byText("paragraph", "https://www.instagram"));
	const state = EditorState.create({
		doc,
		selection: TextSelection.create(doc, start + 1),
		plugins: [history()],
	});
	const joined = run(state, joinBackward);
	const saved = serializeLineage(
		{ doc: joined.doc, frontmatter: null, declarations: baseline.declarations },
		baseline,
	);
	expect(nodeHash(loaded(saved.source).doc)).toBe(nodeHash(joined.doc));
	const undone = run(joined, undo);
	expect(nodeHash(undone.doc)).toBe(nodeHash(doc));
	return {
		saved: saved.source,
		undone: serializeDoc(
			undone.doc,
			createBaseline(saved.source, saved.lineage),
		),
	};
};

describe("joining a paragraph that starts with an escaped link label", () => {
	test.each([
		["at the top level", `Intro *x*.\n\n${A}\n\n${B}\n\nOutro.\n`, "\n\n"],
		[
			"in a callout",
			`<Callout icon="smarty">\n\t${A}\n\n\t${B}\n</Callout>\n`,
			"\n\n\t",
		],
	])(
		"%s removes only the separator, and undo restores it",
		(_, source, gap) => {
			const { saved, undone } = joinThenUndo(source);
			expect(saved).toBe(source.replace(`${A}${gap}${B}`, `${A}${B}`));
			expect(undone).toBe(source);
		},
	);
});

test.each([
	["Some text *x* and b\\_c a\\. here.\n", ""],
	[
		'<Callout icon="smarty">\n\tSome text *x* and b\\_c a\\. here.\n</Callout>\n',
		"\t",
	],
])(
	"a split keeps the second half's bytes, and undo restores them, in %p",
	(source, indent) => {
		const { baseline, doc } = loaded(source);
		const state = EditorState.create({
			doc,
			selection: TextSelection.create(doc, textPos(doc, "and b")),
		});
		const split = run(state, splitBlock);
		const saved = serializeLineage(
			{
				doc: split.doc,
				frontmatter: null,
				declarations: baseline.declarations,
			},
			baseline,
		);
		expect(nodeHash(loaded(saved.source).doc)).toBe(nodeHash(split.doc));
		expect(saved.source).toBe(source.replace(" and", `&#x20;\n\n${indent}and`));
		const after = createBaseline(saved.source, saved.lineage);
		expect(serializeDoc(doc, after)).toBe(source);
	},
);

test("a split right after an inline element keeps the escapes after it", () => {
	const source = "Z<sup>n</sup>\\~\\~Press \\~\\~ now.\n";
	const { baseline, doc } = loaded(source);
	const state = EditorState.create({
		doc,
		selection: TextSelection.create(doc, textPos(doc, "~~Press")),
	});
	const split = run(state, splitBlock);
	const file = serializeDoc(split.doc, baseline);
	expect(nodeHash(loaded(file).doc)).toBe(nodeHash(split.doc));
	expect(file).toBe(source.replace("</sup>", "</sup>\n\n"));
});
