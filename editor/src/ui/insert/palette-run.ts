import type { EditorView } from "prosemirror-view";
import type { Insertable } from "../../chrome/insertables";
import type { InsertOrigin } from "../../chrome/insert-plan";
import { consumeQuery, insertRow, runAtOrigin } from "../../chrome/insert-run";
import { pickAndUpload } from "../../chrome/insert-uploads";

export type RunHandlers = {
	onedit: (pos: number) => void;
	onupload?: (files: File[]) => void;
};

export const runInsertable = (
	view: EditorView,
	slug: string,
	item: Insertable,
	origin: InsertOrigin,
	{ onedit, onupload }: RunHandlers,
): InsertOrigin => {
	if (item.kind === "emoji") return consumeQuery(view, origin);
	if (item.kind === "upload")
		void pickAndUpload(view, slug, item, origin, onupload);
	else if (item.kind === "command")
		runAtOrigin(view, origin, (target) =>
			item.run(target.state, target.dispatch, target),
		);
	else {
		const at = insertRow(view, item, origin);
		view.focus();
		if (at !== null && item.edit) onedit(at);
	}
	return origin;
};
