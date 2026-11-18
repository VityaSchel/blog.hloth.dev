import { friendlyError } from "../../frontend/tools/postkit/media/errors";
import type { Failure } from "../src/media/error-causes";
import {
	createToasts,
	type ErrorDetails,
	type ToastRow,
} from "../src/feedback/toast-catalog";

export const sink = () => {
	const shown = new Map<string, ToastRow>();
	const history: string[] = [];
	return {
		shown,
		history,
		show: (row: ToastRow) => {
			shown.set(row.id, row);
			history.push(`show ${row.id}`);
		},
		dismiss: (id: string) => {
			shown.delete(id);
			history.push(`dismiss ${id}`);
		},
	};
};

export const setup = () => {
	const fake = sink();
	const opened: ErrorDetails[] = [];
	const toasts = createToasts(fake, (details) => opened.push(details));
	return { fake, opened, toasts };
};

export const labels = (row?: ToastRow) =>
	row?.actions.map(({ label }) => label);
export const run = (row: ToastRow | undefined, label: string) =>
	row?.actions.find((action) => action.label === label)?.run();

export const LOG =
	"postkit: /Users/a/Library/Caches/postkit/hdr-pair exited 3\ncannot decode: /var/folders/x/T/upload-7f/IMG_4512.heic";
export const IMAGEIO: Failure = friendlyError(new Error(LOG));
export const SERVER: Failure = { message: "", http: 500 };
export const NAMES = [
	"IMG_4512.heic",
	"already-converted-photo.avif",
	"2026-10-14 Lisbon trip, sunset over the river Tagus from the Miradouro (3).heic",
	`${"already-converted-photo-".repeat(4)}final.avif`,
];
