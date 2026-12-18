import { isCanceled } from "../cancel";
import { grayFrames, matchFrame } from "./match";
import { seekArgs, seekPoint } from "./times";

const WINDOW = 2;

export type PickedSource = {
	source: string;
	at: number;
	from: "upload" | "webm";
	differences?: number[];
};

type Pick = {
	webm: string;
	upload: string | null;
	times: readonly number[];
	index: number;
	scratch: string;
	signal?: AbortSignal;
};

export const pickSource = async ({
	webm,
	upload,
	times,
	index,
	scratch,
	signal,
}: Pick): Promise<PickedSource> => {
	const at = seekPoint(times, index);
	const published: PickedSource = { source: webm, at, from: "webm" };
	if (!upload) return published;
	const first = Math.max(0, index - WINDOW);
	const count = Math.min(times.length, index + WINDOW + 1) - first;
	try {
		const [shown] = await grayFrames(seekArgs(webm, at), 1, scratch, signal);
		const candidates = await grayFrames(
			seekArgs(upload, seekPoint(times, first)),
			count,
			scratch,
			signal,
		);
		const { pick, differences } = matchFrame(shown, candidates, index - first);
		return pick === index - first
			? { source: upload, at, from: "upload", differences }
			: { ...published, differences };
	} catch (error) {
		if (isCanceled(error) || signal?.aborted) throw error;
		return published;
	}
};
