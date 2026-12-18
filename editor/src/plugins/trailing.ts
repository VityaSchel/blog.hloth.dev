import { Plugin, PluginKey } from "prosemirror-state";
import { schema } from "../mdx-doc/schema";
import { endsWithParagraph, trailingPosition } from "../mdx-doc/normalize";

export const trailingParagraph = () =>
	new Plugin({
		key: new PluginKey("trailingParagraph"),
		appendTransaction: (_, __, state) =>
			endsWithParagraph(state.doc)
				? null
				: state.tr.insert(
						trailingPosition(state.doc),
						schema.nodes.paragraph.create(),
					),
	});
