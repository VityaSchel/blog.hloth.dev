import { isCanceled } from "./cancel";
import { runOrThrow } from "./toolchain";

export type StreamRates = {
	video?: number;
	audio?: number;
	hasAudio: boolean;
};

type ProbedStream = { codec_type?: string; bit_rate?: string };

type ProbedFile = {
	streams?: ProbedStream[];
	format?: { bit_rate?: string };
};

const positive = (rate: number) =>
	Number.isFinite(rate) && rate > 0 ? Math.round(rate) : undefined;

const bitsPerSecond = (value?: string) => positive(Number(value));

const streamOf = (streams: ProbedStream[], type: string) =>
	streams.find((stream) => stream.codec_type === type);

export const ratesOf = ({ streams = [], format }: ProbedFile): StreamRates => {
	const audioStream = streamOf(streams, "audio");
	const audio = bitsPerSecond(audioStream?.bit_rate);
	const total = bitsPerSecond(format?.bit_rate);
	const video =
		bitsPerSecond(streamOf(streams, "video")?.bit_rate) ??
		(total === undefined ? undefined : positive(total - (audio ?? 0)));
	return {
		...(video === undefined ? {} : { video }),
		...(audio === undefined ? {} : { audio }),
		hasAudio: audioStream !== undefined,
	};
};

export const probeStreams = async (
	path: string,
	signal?: AbortSignal,
): Promise<StreamRates | undefined> => {
	try {
		const raw = await runOrThrow(
			[
				"ffprobe",
				"-v",
				"error",
				"-show_entries",
				"stream=codec_type,bit_rate:format=bit_rate",
				"-of",
				"json",
				path,
			],
			signal,
		);
		return ratesOf(JSON.parse(raw) as ProbedFile);
	} catch (error) {
		if (isCanceled(error)) throw error;
		return undefined;
	}
};
