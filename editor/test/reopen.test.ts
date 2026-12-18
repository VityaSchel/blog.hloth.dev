import { describe, expect, test } from "bun:test";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { childrenOf } from "../src/mdx-doc/to-mdast";
import {
	createBaseline,
	serializeBlock,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { loaded, paragraph } from "./doc-fixture";

const SOURCE = `Intro.

<Callout icon="smarty">
	Thrtant information.<Callout icon="gpl">**CHANGE MIT!!!**</Callout>
</Callout>

<Callout icon="jojo">
	<Callout icon="smarty">
		Nested body.
	</Callout>
</Callout>

<Callout
	icon="giggity"
>
	Multi-line tag.
</Callout>

Outro.
`;

const doc = (children: PmNode[]) =>
	schema.nodes.doc.create(null, Fragment.fromArray(children));
const emptied = (node: PmNode) => node.type.create(node.attrs, Fragment.empty);
const replaced = (blocks: PmNode[], index: number, node: PmNode) =>
	blocks.map((block, position) => (position === index ? node : block));

const deleteThenUndo = (edit: (blocks: PmNode[]) => PmNode[]) => {
	const { baseline, doc: original } = loaded(SOURCE);
	const saved = serializeDoc(doc(edit(childrenOf(original))), baseline);
	return { saved, undone: serializeDoc(original, createBaseline(saved)) };
};

describe("undoing the deletion of a component's only child", () => {
	test("a top-level callout returns byte-identical", () => {
		const { saved, undone } = deleteThenUndo((blocks) =>
			replaced(blocks, 1, emptied(blocks[1])),
		);
		expect(saved).toContain('\n<Callout icon="smarty" />\n');
		expect(undone).toBe(SOURCE);
	});

	test("a nested callout returns byte-identical", () => {
		const { saved, undone } = deleteThenUndo((blocks) => {
			const [inner] = childrenOf(blocks[2]);
			const outer = blocks[2].type.create(blocks[2].attrs, emptied(inner));
			return replaced(blocks, 2, outer);
		});
		expect(saved).toContain(
			'<Callout icon="jojo">\n\t<Callout icon="smarty" />',
		);
		expect(undone).toBe(SOURCE);
	});

	test("a multi-line opening tag keeps its layout", () => {
		const { saved, undone } = deleteThenUndo((blocks) =>
			replaced(blocks, 3, emptied(blocks[3])),
		);
		expect(saved).toContain('<Callout\n\ticon="giggity"\n/>');
		expect(undone).toBe(SOURCE);
	});
});

describe("a self-closing component gaining a child", () => {
	const source = `Intro.\n\n<Callout icon="smarty" />\n\nOutro.\n`;
	const { baseline, doc: original } = loaded(source);
	const blocks = childrenOf(original);
	const filled = blocks[1].type.create(
		blocks[1].attrs,
		paragraph("A fresh body."),
	);

	test("takes the canonical tab-indented multi-line form", () => {
		const output = serializeDoc(doc(replaced(blocks, 1, filled)), baseline);
		expect(output).toBe(
			`Intro.\n\n<Callout icon="smarty">\n\tA fresh body.\n</Callout>\n\nOutro.\n`,
		);
		expect(output).toContain(serializeBlock(filled));
	});
});
