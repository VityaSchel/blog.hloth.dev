import { Plugin } from "prosemirror-state";

const TITLE_PLACEHOLDER = "Post title";

export const titlePlaceholder = () =>
	new Plugin({
		props: {
			attributes: (state): Record<string, string> =>
				state.doc.content.size ? {} : { "data-placeholder": TITLE_PLACEHOLDER },
		},
	});
