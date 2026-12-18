import { Plugin } from "prosemirror-state";
import { holdsOnlyUrl } from "../chrome/bare-url";
import {
	keepPaste,
	linkPaste,
	pastedUrl,
	pasteUrlKey,
	type PastedUrl,
} from "../chrome/paste-url";

export const pasteUrl = () =>
	new Plugin<PastedUrl | null>({
		key: pasteUrlKey,
		state: {
			init: () => null,
			apply(tr, value) {
				const meta = tr.getMeta(pasteUrlKey) as PastedUrl | null | undefined;
				if (meta !== undefined) return meta;
				return value && keepPaste(value, tr);
			},
		},
		props: {
			handlePaste(view, event, slice) {
				const data = event.clipboardData;
				if (!data || data.files.length) return false;
				const url = pastedUrl(data.getData("text/plain"));
				if (!url || !holdsOnlyUrl(url, data.getData("text/html"), slice))
					return false;
				const tr = linkPaste(view.state, url);
				if (!tr) return false;
				view.dispatch(tr);
				return true;
			},
		},
	});
