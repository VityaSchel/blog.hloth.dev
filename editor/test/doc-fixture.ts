import {
	EditorState,
	TextSelection,
	type Plugin,
	type Transaction,
} from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { Fragment, type Node as PmNode } from "prosemirror-model";
import { Transform } from "prosemirror-transform";
import { schema } from "../src/mdx-doc/schema";
import { stripSpans } from "../src/mdx-doc/spans";
import { parseMdx, stringifyMdx } from "../src/mdx-doc/processor";
import { docFromMdast } from "../src/mdx-doc/from-mdast";
import { childrenOf, mdastFromDoc } from "../src/mdx-doc/to-mdast";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";

export const paragraph = (text = "") =>
	schema.nodes.paragraph.create(null, text ? schema.text(text) : null);

export const callout = (...children: PmNode[]) =>
	schema.nodes.callout.createChecked(
		{ name: "Callout", attributes: [] },
		children,
	);

export const caretState = (doc: PmNode, from: number, to = from) =>
	EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });

export const figureDoc = () =>
	schema.nodes.doc.create(null, [
		paragraph("one"),
		schema.nodes.image.createChecked({
			name: "Image",
			attributes: [{ kind: "string", name: "alt", value: "a" }],
		}),
		paragraph("three"),
	]);

type Dispatching = (
	state: EditorState,
	dispatch: (tr: Transaction) => void,
) => boolean;

export const attempt = (state: EditorState, command: Dispatching) => {
	let next = state;
	const handled = command(state, (tr) => (next = next.apply(tr)));
	return { handled, state: next };
};

export const run = (state: EditorState, command: Dispatching) =>
	attempt(state, command).state;

export const typeText = (view: EditorView, text: string) => {
	for (const char of text) {
		const { from, to } = view.state.selection;
		const insert = () => view.state.tr.insertText(char, from, to);
		if (
			!view.someProp("handleTextInput", (handler) =>
				handler(view, from, to, char, insert),
			)
		)
			view.dispatch(insert());
	}
};

export const typedState = (
	doc: PmNode,
	text: string,
	plugins: Plugin[],
	at = 1,
) => {
	const view = new EditorView(document.createElement("div"), {
		state: EditorState.create({
			doc,
			selection: TextSelection.create(doc, at),
			plugins,
		}),
	});
	typeText(view, text);
	const { state } = view;
	view.destroy();
	return state;
};

export const docOf = (source: string) => docFromMdast(parseMdx(source), source);

export const markdownOf = (doc: PmNode) =>
	stringifyMdx(mdastFromDoc(doc)).trim();

export const loaded = (source: string) => {
	const baseline = createBaseline(source);
	return { baseline, doc: stripSpans(docFromBaseline(baseline)) };
};

export const textPos = (doc: PmNode, text: string) => {
	let found = -1;
	doc.descendants((node, pos) => {
		if (found < 0 && node.isText && node.text?.includes(text))
			found = pos + node.text.indexOf(text);
	});
	return found;
};

export const typeAfter = (doc: PmNode, needle: string, text: string) => {
	const at = textPos(doc, needle) + needle.length;
	return new Transform(doc).insert(
		at,
		schema.text(text, doc.resolve(at).marks()),
	).doc;
};

export const find = (doc: PmNode, match: (node: PmNode) => boolean) => {
	let found = -1;
	doc.descendants((node, pos) => {
		if (found < 0 && match(node)) found = pos;
		return found < 0;
	});
	if (found < 0) throw new Error("no such node");
	return found;
};

export const byText = (type: string, text: string) => (node: PmNode) =>
	node.type.name === type && node.textContent.startsWith(text);

export const byName = (name: string) => (node: PmNode) =>
	node.type.name === name;

export const replaceAt = (
	node: PmNode,
	[index, ...rest]: number[],
	edit: (node: PmNode) => PmNode,
): PmNode => {
	if (index === undefined) return edit(node);
	const children = childrenOf(node).map((child, position) =>
		position === index ? replaceAt(child, rest, edit) : child,
	);
	return node.type.create(node.attrs, Fragment.fromArray(children));
};

export const edited = (
	source: string,
	path: number[],
	edit: (node: PmNode) => PmNode,
) => {
	const { baseline, doc } = loaded(source);
	return serializeDoc(replaceAt(doc, path, edit), baseline);
};

export const withChildren = (children: PmNode[]) => (node: PmNode) =>
	node.type.create(node.attrs, Fragment.fromArray(children));
