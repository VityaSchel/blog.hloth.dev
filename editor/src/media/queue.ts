import type { EditorView } from "prosemirror-view";
import { UPLOAD_META } from "../save/transport";
import {
	addPlaceholders,
	focusReturnFrom,
	pinPlaceholders,
	placeholderPosition,
	removePlaceholder,
} from "../plugins/upload";
import { blankItemsAt, carouselAround } from "./carousel";
import { revealTile, uploadCard } from "./card-dom";
import { showBatchLabel } from "./batch-label";
import {
	assetKind,
	dispatchPlacement,
	placeCarousel,
	placeSelected,
	placeUpload,
	settledNoun,
} from "./place";
import { settleBatch, type Member, type SettleTarget } from "./batch-outcome";
import { placeOnBlank, type Placed } from "./blank-batch";
import { chainAppend } from "./upload-history";
import { rememberUpload } from "./client";
import {
	forgetUpload,
	newBatch,
	startUpload,
	uploadOf,
} from "./uploads.svelte";
import { isSettled } from "./machine";
import { batchVoice } from "./upload-voice";
import { sayUpload } from "./live-regions";
import { markLanding } from "./landing";
import type { Node as PmNode } from "prosemirror-model";

type Result = Parameters<typeof placeUpload>[2];

export const queueUploads = (
	view: EditorView,
	slug: string,
	files: File[],
	at: number,
	target: SettleTarget = "gap",
) => {
	if (!files.length) return [];
	const layout = carouselAround(view.state.doc, at) ? "tile" : "block";
	const blanks = blankItemsAt(view.state.doc, at);
	const batch = newBatch();
	const placeholders: number[] = [];
	const pending = files.map(() => true);
	const ready: (Result | undefined)[] = [];
	let gathering = layout === "block" && (files.length > 1 || target !== "gap");
	let chained: PmNode | null = null;
	const voice = batchVoice(files.length, sayUpload);
	const finish = (index: number, uploadId: string) => {
		pending[index] = false;
		removePlaceholder(view, placeholders[index]);
		forgetUpload(uploadId);
	};
	const waitingBefore = (index: number) =>
		pending.slice(0, index).filter((open, earlier) => open && earlier < blanks)
			.length;
	const place = (index: number, result: Result) => {
		const position = placeholderPosition(view.state, placeholders[index]);
		const blank = index < blanks ? waitingBefore(index) : null;
		finish(index, started[index].id);
		if (position === undefined) return;
		const tr =
			layout === "block" && view.state.selection === untouched
				? placeSelected(view.state, position, result)
				: placeUpload(view.state, position, result, blank);
		const earlier = placeholders
			.slice(0, index)
			.filter(
				(id, earlier) =>
					pending[earlier] && placeholderPosition(view.state, id) === position,
			);
		pinPlaceholders(tr, earlier, tr.mapping.map(position, -1));
		tr.setMeta(UPLOAD_META, result.files[0]);
		if (layout === "block") dispatchPlacement(view, tr);
		else view.dispatch(chainAppend(tr, chained));
		markLanding([started[index].id], view, tr);
		if (layout !== "block") chained = view.state.doc;
	};
	const memberOf = (index: number): Member => {
		const result = ready[index];
		if (result)
			return {
				status: "done",
				kind: assetKind(result.files) === "Video" ? "video" : "image",
			};
		if (!pending[index]) return { status: "canceled" };
		if (inFlight(index)) return { status: "pending" };
		return {
			status: "failed",
			name: files[index].name,
			failure: { message: "" },
		};
	};
	const placeGroup = (
		items: number[],
		build: (position: number, results: Result[]) => Placed | null = (
			position,
			results,
		) => placeCarousel(view.state, position, results),
	) => {
		const position = placeholderPosition(view.state, placeholders[items[0]]);
		const results = items.map((index) => ready[index]!);
		for (const index of items) finish(index, started[index].id);
		if (position === undefined) return;
		const { tr, end } =
			build(position, results) ?? placeCarousel(view.state, position, results);
		const failed = placeholders.filter((_, index) => pending[index]);
		pinPlaceholders(tr, failed, end);
		dispatchPlacement(view, tr.setMeta(UPLOAD_META, results[0].files[0]));
		const landed = items.map((index) => started[index].id);
		markLanding(landed, view, tr);
		for (const result of results.slice(1))
			view.dispatch(view.state.tr.setMeta(UPLOAD_META, result.files[0]));
	};
	const gather = () => {
		const outcome = settleBatch(
			target,
			files.map((_, index) => memberOf(index)),
		);
		if (!outcome) return true;
		gathering = false;
		hideLabel();
		const { insert } = outcome;
		if (target !== "gap" && insert && insert.placement !== "after") {
			placeGroup(insert.items, (position, results) =>
				placeOnBlank(view.state, position, insert, results),
			);
			return true;
		}
		if (insert?.block !== "carousel") return false;
		placeGroup(insert.items);
		return true;
	};
	const inFlight = (index: number) => {
		const state = uploadOf(started[index].id)?.state;
		return state !== undefined && !isSettled(state);
	};
	const flush = () => {
		if (gathering && gather()) return;
		for (const [index, open] of pending.entries()) {
			if (!open) continue;
			const result = ready[index];
			if (result) place(index, result);
			else if (inFlight(index)) return;
		}
	};
	const started = files.map((file, index) =>
		startUpload(
			slug,
			file,
			(result, upload) => {
				rememberUpload(result, upload.file);
				ready[index] = result;
				flush();
			},
			batch,
			undefined,
			(state) => {
				const upload = uploadOf(started[index]?.id ?? "");
				voice(index, state, upload?.name ?? file.name, settledNoun(state));
				if (state.phase !== "done") flush();
			},
		),
	);
	const hideLabel =
		gathering && files.length > 1
			? showBatchLabel(
					view,
					at,
					started.map((upload) => upload.id),
				)
			: () => {};
	placeholders.push(
		...addPlaceholders(
			view,
			at,
			started.map((upload, index) =>
				uploadCard(upload.id, layout, () => {
					const returnFocus = focusReturnFrom(view, placeholders[index]);
					finish(index, upload.id);
					returnFocus();
					flush();
				}),
			),
		),
	);
	const untouched = view.state.selection;
	if (layout === "tile") revealTile(view, started[0].id);
	return started;
};
