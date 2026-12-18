import { Plugin, PluginKey } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { footnotesIn, footnotesSection } from "../footnotes";
import { identifierOf } from "../mdx-doc/from-mdast/footnotes";
import { isEmptyDefinition } from "./tight-lists";

type Backref = { identifier: string; ordinal: number; repeat: number };

const backrefLink = ({ identifier, ordinal, repeat }: Backref) => {
	const suffix = repeat > 1 ? `-${repeat}` : "";
	const link = document.createElement("a");
	link.href = `#user-content-fnref-${identifier}${suffix}`;
	link.setAttribute("data-footnote-backref", "");
	link.setAttribute("aria-label", `Back to reference ${ordinal}${suffix}`);
	link.className = "data-footnote-backref";
	link.contentEditable = "false";
	link.draggable = false;
	link.append("↩");
	if (repeat > 1) {
		const sup = document.createElement("sup");
		sup.textContent = String(repeat);
		link.append(sup);
	}
	link.addEventListener("click", (event) => event.preventDefault());
	return link;
};

const widgetsFor = (
	backref: Backref,
	pos: number,
	spaced: boolean,
	side: number,
): Decoration[] => {
	const key = `backref-${backref.identifier}-${backref.ordinal}-${backref.repeat}`;
	const link = Decoration.widget(pos, () => backrefLink(backref), {
		side: side + 1,
		key,
		raw: true,
		ignoreSelection: true,
	});
	if (!spaced) return [link];
	const space = Decoration.widget(pos, () => document.createTextNode(" "), {
		side,
		key: `${key}-space`,
	});
	return [space, link];
};

const definitionBackrefs = (
	definition: PmNode,
	pos: number,
	ordinal: number,
	references: number,
) => {
	const empty = isEmptyDefinition(definition);
	const at = empty ? pos + 1 : pos + definition.nodeSize - 2;
	const identifier = identifierOf(definition);
	return Array.from({ length: Math.max(references, 1) }, (_, index) =>
		widgetsFor(
			{ identifier, ordinal, repeat: index + 1 },
			at,
			index > 0 || !empty,
			index * 2 + 1,
		),
	).flat();
};

const backrefs = (doc: PmNode) => {
	const section = footnotesSection(doc);
	if (!section) return DecorationSet.empty;
	const { references } = footnotesIn(doc);
	const decorations: Decoration[] = [];
	section.node.forEach((definition, offset, index) => {
		const count = references.get(identifierOf(definition))?.length ?? 0;
		decorations.push(
			...definitionBackrefs(
				definition,
				section.pos + 1 + offset,
				index + 1,
				count,
			),
		);
	});
	return DecorationSet.create(doc, decorations);
};

const backrefKey = new PluginKey<DecorationSet>("postkit-footnote-backrefs");

export const footnoteBackrefs = () =>
	new Plugin<DecorationSet>({
		key: backrefKey,
		state: {
			init: (_config, state) => backrefs(state.doc),
			apply: (tr, previous) => (tr.docChanged ? backrefs(tr.doc) : previous),
		},
		props: { decorations: (state) => backrefKey.getState(state) },
	});
