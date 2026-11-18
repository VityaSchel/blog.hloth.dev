import { expect } from "bun:test";
import { EditorState } from "prosemirror-state";
import type { Node as PmNode } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { stripSpans } from "../src/mdx-doc/spans";
import type { Placement } from "../src/chrome/drop-rules";
import { dropBlock } from "../src/chrome/drop-move";

const FRONT = '---\ntitle: "Drops"\n---\n\n';
const IMPORT = 'import one from "./one.avif";\n\n';

export const bodyOf = (file: string) =>
	file.slice(FRONT.length).replace(IMPORT, "");

export const load = (body: string) => {
	const source = FRONT + IMPORT + body;
	const baseline = createBaseline(source);
	return { baseline, doc: docFromBaseline(baseline) };
};

export const drop = (
	body: string,
	source: number | ((doc: PmNode) => number),
	placement: (doc: PmNode) => Placement,
) => {
	const { baseline, doc } = load(body);
	const state = EditorState.create({ doc });
	const from = typeof source === "number" ? source : source(doc);
	const tr = dropBlock(state, from, placement(doc));
	if (!tr) return null;
	const file = serializeDoc(tr.doc, baseline);
	const reparsed = stripSpans(docFromBaseline(createBaseline(file)));
	expect(reparsed.toJSON()).toEqual(stripSpans(tr.doc).toJSON());
	return bodyOf(file);
};
