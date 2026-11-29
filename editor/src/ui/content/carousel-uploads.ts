import { cardActionsOf, SLOT } from "../../media/card-actions";
import type { SlotPlace } from "./carousel-slots";
import { cardView, type CardView } from "../../media/card-view";
import { ACCEPT, pickFile } from "../../media/client";
import { chooseAnotherFile, uploadOf } from "../../media/uploads.svelte";
import { openDetails } from "../../feedback/details.svelte";

export type UploadRow = {
	id: string;
	at: number;
	name: string;
	preview: string | null;
	view: CardView;
};

export {
	albumSlot,
	rowsAt,
	slotPlaces,
	type SlotPlace,
} from "./carousel-slots";

export type UploadAction = "cancel" | "retry" | "choose" | "details";

export const uploadRows = (places: SlotPlace[], now: number): UploadRow[] =>
	places.flatMap(({ id, at }) => {
		const upload = uploadOf(id);
		if (!upload) return [];
		return [
			{
				id,
				at,
				name: upload.name,
				preview: upload.preview,
				view: cardView(upload, Math.max(0, now - upload.since)),
			},
		];
	});

const slotOf = (root: Element | null, id: string) =>
	root?.querySelector(`${SLOT}[data-upload-slot="${CSS.escape(id)}"]`) ?? null;

export const runUploadAction = async (
	root: Element | null,
	row: UploadRow,
	action: UploadAction,
) => {
	if (action === "details") {
		if (row.view.alert)
			openDetails({ title: row.view.alert.title, log: row.view.alert.log });
		return;
	}
	if (action === "choose") {
		const file = await pickFile(ACCEPT.media);
		if (file) chooseAnotherFile(row.id, file);
		return;
	}
	const slot = slotOf(root, row.id);
	const actions = slot && cardActionsOf(slot);
	if (action === "retry") actions?.retry();
	else actions?.remove();
};
