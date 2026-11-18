import { Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

type ObservedView = EditorView & {
	focused?: boolean;
	domObserver?: { flush(): void };
};

const readClickedSelection = (view: ObservedView) => {
	if (!view.isDestroyed && view.hasFocus()) view.domObserver?.flush();
};

export const focusSelection = () =>
	new Plugin({
		props: {
			handleDOMEvents: {
				focus(view: ObservedView) {
					if (!view.focused) setTimeout(() => readClickedSelection(view));
					return false;
				},
			},
		},
	});
