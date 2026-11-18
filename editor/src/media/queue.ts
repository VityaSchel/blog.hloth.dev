import type { EditorView } from "prosemirror-view";
import { UPLOAD_META } from "../save/transport";
import {
	addPlaceholders,
	pinPlaceholders,
	placeholderPosition,
	removePlaceholder,
} from "../plugins/upload";
import { carouselAround, isBlankItem } from "./carousel";
import { uploadCard } from "./card-dom";
import {
	assetKind,
	dispatchPlacement,
	placeCarousel,
	placeUpload,
} from "./place";
import { settleBatch, type Member } from "./batch-outcome";
import { chainAppend } from "./upload-history";
import { rememberUpload } from "./client";
import {
	forgetUpload,
	newBatch,
	startUpload,
	uploadOf,
} from "./uploads.svelte";
import { isSettled } from "./machine";
import type { Node as PmNode } from "prosemirror-model";

const blanksAt = (view: EditorView, at: number) =>
	carouselAround(view.state.doc, at)?.node.children.filter(isBlankItem)
		.length ?? 0;

const revealTile = (view: EditorView, id: string) =>
	requestAnimationFrame(() =>
		view.dom
			.querySelector(`[data-upload-slot="${CSS.escape(id)}"]`)
			?.scrollIntoView({ block: "nearest", inline: "nearest" }),
	);

type Result = Parameters<typeof placeUpload>[2];

export const queueUploads = (
	view: EditorView,
	slug: string,
	files: File[],
	at: number,
) => {
	if (!files.length) return [];
	const layout = carouselAround(view.state.doc, at) ? "tile" : "block";
	const blanks = blanksAt(view, at);
	const batch = newBatch();
	const placeholders: number[] = [];
	const pending = files.map(() => true);
	const ready: (Result | undefined)[] = [];
	let gathering = layout === "block" && files.length > 1;
	let chained: PmNode | null = null;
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
		const tr = placeUpload(view.state, position, result, blank);
		const earlier = placeholders
			.slice(0, index)
			.filter(
				(id, earlier) =>
					pending[earlier] && placeholderPosition(view.state, id) === position,
			);
		pinPlaceholders(tr, earlier, tr.mapping.map(position, -1));
		tr.setMeta(UPLOAD_META, result.files[0]);
		if (layout === "block") return dispatchPlacement(view, tr);
		view.dispatch(chainAppend(tr, chained));
		chained = view.state.doc;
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
	const placeGroup = (items: number[]) => {
		const position = placeholderPosition(view.state, placeholders[items[0]]);
		const results = items.map((index) => ready[index]!);
		for (const index of items) finish(index, started[index].id);
		if (position === undefined) return;
		const { tr, end } = placeCarousel(view.state, position, results);
		const failed = placeholders.filter((_, index) => pending[index]);
		pinPlaceholders(tr, failed, end);
		dispatchPlacement(view, tr.setMeta(UPLOAD_META, results[0].files[0]));
		for (const result of results.slice(1))
			view.dispatch(view.state.tr.setMeta(UPLOAD_META, result.files[0]));
	};
	const gather = () => {
		const outcome = settleBatch(
			"gap",
			files.map((_, index) => memberOf(index)),
		);
		if (!outcome) return true;
		gathering = false;
		if (outcome.insert?.block !== "carousel") return false;
		placeGroup(outcome.insert.items);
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
			(result) => {
				rememberUpload(result, file);
				ready[index] = result;
				flush();
			},
			batch,
			undefined,
			(state) => state.phase !== "done" && flush(),
		),
	);
	placeholders.push(
		...addPlaceholders(
			view,
			at,
			started.map((upload, index) =>
				uploadCard(upload.id, layout, () => {
					finish(index, upload.id);
					flush();
				}),
			),
		),
	);
	if (layout === "tile") revealTile(view, started[0].id);
	return started;
};
