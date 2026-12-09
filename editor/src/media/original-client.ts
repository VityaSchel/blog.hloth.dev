import { formatBytes } from "./media-meta";
import { NETWORK_MESSAGE } from "./protocol";

export const ORIGINAL_ENDPOINT = "/_editor/original";

export const ACCEPT_ORIGINAL =
	"image/*,.heic,.heif,.avif,.dng,.tif,.tiff,.jpg,.jpeg,.png,.webp,.gif";

export type OriginalFacts = {
	name: string;
	format: string;
	bytes: number;
	width: number | null;
	height: number | null;
	downloads: boolean;
};

export type OriginalInfo = {
	stored: OriginalFacts | null;
	shipped: OriginalFacts | null;
};

export type OriginalResult =
	| { status: "ok"; identifier: string; facts: OriginalFacts }
	| { status: "error"; message: string };

export const fetchOriginal = async (
	slug: string,
	src: string,
	original: string | null,
): Promise<OriginalInfo | null> => {
	const query = new URLSearchParams({ slug, src });
	if (original) query.set("original", original);
	try {
		const response = await fetch(`${ORIGINAL_ENDPOINT}?${query}`);
		return response.ok ? ((await response.json()) as OriginalInfo) : null;
	} catch {
		return null;
	}
};

export const shipOriginal = async (
	slug: string,
	src: string,
	file?: File,
): Promise<OriginalResult> => {
	const form = new FormData();
	form.set("slug", slug);
	form.set("src", src);
	if (file) form.set("file", file);
	try {
		const response = await fetch(ORIGINAL_ENDPOINT, {
			method: "POST",
			body: form,
		});
		return (await response.json()) as OriginalResult;
	} catch {
		return { status: "error", message: NETWORK_MESSAGE };
	}
};

export const factsLine = (facts: OriginalFacts) =>
	[
		facts.format,
		facts.width && facts.height ? `${facts.width} × ${facts.height}` : null,
		formatBytes(facts.bytes),
	]
		.filter(Boolean)
		.join(" · ");

const downloadNote = (facts: OriginalFacts) =>
	facts.downloads ? " Most browsers download this format." : "";

export type OriginalState = {
	on: boolean;
	busy: boolean;
	info: OriginalInfo | null;
};

export const originalDescription = ({ on, busy, info }: OriginalState) => {
	if (busy) return "Copying the original without location or camera details…";
	const shipped = info?.shipped;
	if (on && shipped)
		return `Opens ${factsLine(shipped)}.${downloadNote(shipped)}`;
	if (on) return "Opens the original copied next to the post.";
	const stored = info?.stored;
	if (stored)
		return `Links the uploaded ${factsLine(stored)}, without location or camera details.${downloadNote(stored)}`;
	if (info) return "No stored upload for this image. Choose the original file.";
	return "Clicking the image opens the untouched upload.";
};
