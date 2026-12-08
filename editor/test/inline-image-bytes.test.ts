import { describe, expect, test } from "bun:test";
import { history, undo } from "prosemirror-history";
import { EditorState, TextSelection } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import { createBaseline, serializeDoc } from "../src/mdx-doc/serialize";
import { serializeLineage } from "../src/mdx-doc/serialize/index";
import type { Baseline } from "../src/mdx-doc/serialize";
import { nodeHash } from "../src/mdx-doc/hash";
import { inlineImageAttrs } from "../src/mdx-doc/inline-image-attributes";
import { landInlineImage, landReplacement } from "../src/media/inline-landing";
import { loaded, textPos } from "./doc-fixture";

const imageAt = (doc: PmNode, index = 0) => {
	const found: number[] = [];
	doc.descendants((node, pos) => {
		if (node.type.name === "inlineImage") found.push(pos);
	});
	return found[index];
};

const saved = (source: string, change: (state: EditorState) => EditorState) => {
	const { baseline, doc } = loaded(source);
	const next = change(EditorState.create({ doc, plugins: [history()] }));
	const file = serializeDoc(next.doc, baseline);
	expect(nodeHash(loaded(file).doc)).toBe(nodeHash(next.doc));
	return { file, next, baseline };
};

const withAlt =
	(alt: string, index = 0) =>
	(state: EditorState) => {
		const pos = imageAt(state.doc, index);
		const node = state.doc.nodeAt(pos)!;
		const attrs = inlineImageAttrs(node, [
			{ kind: "string", name: "alt", value: alt },
		]);
		return state.apply(state.tr.setNodeMarkup(pos, undefined, attrs));
	};

const removed =
	(index = 0) =>
	(state: EditorState) => {
		const pos = imageAt(state.doc, index);
		return state.apply(state.tr.delete(pos, pos + 1));
	};

const replaced = (file: string) => (state: EditorState) => {
	const end = imageAt(state.doc) + 1;
	return state.apply(landReplacement(state, end, { files: [file] })!);
};

const insertedAfter = (needle: string) => (state: EditorState) => {
	const at = textPos(state.doc, needle) + needle.length;
	const caret = state.apply(
		state.tr.setSelection(TextSelection.create(state.doc, at)),
	);
	return caret.apply(landInlineImage(caret, at, { files: ["new.avif"] })!);
};

const HARD = 'Some&#x20;text \\_x\\_ and ![](./a.avif "T"), *end*.\n';

describe("alt text edits change only the alt", () => {
	test.each([
		["plain", "A ![](./a.avif) b.\n", "a face", "A ![a face](./a.avif) b.\n"],
		[
			"references and a title",
			HARD,
			"a *b*",
			HARD.replace("![]", "![a \\*b\\*]"),
		],
		[
			"an angle-bracket URL",
			"A ![x](<./a b.avif>) b.\n",
			"y",
			"A ![y](<./a b.avif>) b.\n",
		],
		["emptied", "A ![old](./a.avif) b.\n", "", "A ![](./a.avif) b.\n"],
		[
			"line breaks folded",
			"A ![](./a.avif) b.\n",
			"one\ntwo",
			"A ![one two](./a.avif) b.\n",
		],
	])("%s", (_, source, alt, expected) => {
		expect(saved(source, withAlt(alt)).file).toBe(expected);
	});

	test("in a list item, a quote and a callout", () => {
		for (const source of [
			"- one ![](./a.avif) &amp;\n- two\n",
			"> quoted ![](./a.avif) &amp;\n",
			'<Callout icon="smarty">\n\tHi ![](./a.avif) &amp; there.\n</Callout>\n',
		])
			expect(saved(source, withAlt("z")).file).toBe(
				source.replace("![]", "![z]"),
			);
	});
});

describe("replace, delete and insert splice one image", () => {
	test("replace keeps alt and title and the rest of the line", () => {
		expect(saved(HARD, replaced("b.avif")).file).toBe(
			HARD.replace("./a.avif", "./b.avif"),
		);
	});

	test("delete removes exactly the image's bytes", () => {
		expect(saved(HARD, removed()).file).toBe(
			HARD.replace('![](./a.avif "T")', ""),
		);
		const twins = "![](./a.avif)![](./b.avif) twins\n";
		expect(saved(twins, removed(1)).file).toBe("![](./a.avif) twins\n");
	});

	test.each([
		[
			"between words",
			"Some&#x20;text \\_x\\_ here.\n",
			"text ",
			"Some&#x20;text ![](./new.avif)\\_x\\_ here.\n",
		],
		[
			"inside bold",
			"**bold words** &amp; rest\n",
			"bold ",
			"**bold ![](./new.avif)words** &amp; rest\n",
		],
		[
			"inside a link",
			"[a site](https://x.org) &amp;\n",
			"a ",
			"[a ![](./new.avif)site](https://x.org) &amp;\n",
		],
		[
			"at the end",
			"End &amp; here\n",
			"here",
			"End &amp; here![](./new.avif)\n",
		],
	])("insert %s", (_, source, after, expected) => {
		expect(saved(source, insertedAfter(after)).file).toBe(expected);
	});

	test("an inserted image is selected when the caret waited for it", () => {
		const { next } = saved("Wait here.\n", insertedAfter("Wait "));
		expect(next.selection.from).toBe(imageAt(next.doc));
		expect(next.selection.to).toBe(imageAt(next.doc) + 1);
	});

	test("untouched paragraphs keep their bytes", () => {
		const source = `First &amp; *one*.\n\n${HARD}\nLast\\_line.\n`;
		expect(saved(source, withAlt("q")).file).toBe(
			source.replace('![](./a.avif "T")', '![q](./a.avif "T")'),
		);
	});
});

const save = (doc: PmNode, baseline: Baseline) => {
	const lineage = serializeLineage(
		{ doc, frontmatter: null, declarations: baseline.declarations },
		baseline,
	);
	return createBaseline(lineage.source, lineage.lineage);
};

describe("undo restores the file byte for byte", () => {
	test.each([
		["an alt edit", withAlt("x")],
		["a delete", removed()],
		["a replace", replaced("b.avif")],
		["an insert", insertedAfter("text ")],
	])("after %s and a save", (_, change) => {
		const { next, baseline } = saved(HARD, change);
		const after = save(next.doc, baseline);
		let back = next;
		undo(back, (tr) => (back = back.apply(tr)));
		expect(serializeDoc(back.doc, after)).toBe(HARD);
	});
});
