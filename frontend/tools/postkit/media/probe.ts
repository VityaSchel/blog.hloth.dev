import { runOrThrow } from "./toolchain";
import { isHdr, probeHdr, type HdrReport } from "./hdr/pair";
import { alternateHeadroomOf, avifBaseOf, type AvifBase } from "./hdr/gain-map";
import { decideFormat, isAnimated, type Decision } from "./formats";
import { probeStreams, type StreamRates } from "./streams";

type SourceKind = "still" | "video";

export type SourceGainMap = { stops: number; tonemap?: AvifBase };

export type Probe = {
	path: string;
	kind: SourceKind;
	iccDescription?: string;
	hdr?: HdrReport;
	gainMap?: SourceGainMap;
	subsampled: boolean;
	mimeType?: string;
	duration?: number;
	streams?: StreamRates;
	decision?: Decision;
};

type ExifRecord = Record<string, unknown>;

const exif = async (
	path: string,
	signal?: AbortSignal,
): Promise<ExifRecord> => {
	const raw = await runOrThrow(["exiftool", "-j", "-G1", "-n", path], signal);
	return (JSON.parse(raw)[0] ?? {}) as ExifRecord;
};

const text = (record: ExifRecord, ...keys: string[]): string | undefined => {
	for (const [key, value] of Object.entries(record))
		if (keys.some((candidate) => key.endsWith(`:${candidate}`)))
			return String(value);
	return undefined;
};

const VIDEO_MIME = /^video\//;

const durationOf = (record: ExifRecord) => {
	const seconds = Number(text(record, "Duration", "MediaDuration"));
	return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
};

const readsAsImage = (mimeType: string) =>
	mimeType.startsWith("image/") && mimeType !== "image/svg+xml";

const gainMapStops = async (path: string, mimeType: string) => {
	if (mimeType !== "image/avif") return null;
	const stops = await alternateHeadroomOf(path);
	return stops !== null && stops > 0 ? stops : null;
};

const hdrSource = async (
	path: string,
	report: HdrReport | null,
	stops: number | null,
): Promise<{ hdr?: HdrReport; gainMap?: SourceGainMap }> => {
	if (isHdr(report))
		return { hdr: report, ...(stops === null ? {} : { gainMap: { stops } }) };
	if (stops === null) return {};
	const base = await avifBaseOf(path);
	if (!base) return {};
	const { width, height } = base;
	return {
		hdr: { width, height, headroom: 2 ** stops },
		gainMap: { stops, tonemap: base },
	};
};

export const probe = async (
	path: string,
	signal?: AbortSignal,
): Promise<Probe> => {
	const record = await exif(path, signal);
	const mimeType = text(record, "MIMEType") ?? "application/octet-stream";
	const kind: SourceKind = VIDEO_MIME.test(mimeType) ? "video" : "still";
	const animated = isAnimated(record);
	const decodable = kind === "still" && readsAsImage(mimeType) && !animated;
	const stops = decodable ? await gainMapStops(path, mimeType) : null;
	const report = decodable
		? await probeHdr(path).catch((error: unknown) => {
				if (stops === null) throw error;
				return null;
			})
		: null;
	const source = await hdrSource(path, report, stops);
	const sampling = text(record, "YCbCrSubSampling");
	const duration = kind === "video" ? durationOf(record) : undefined;
	const streams =
		kind === "video" ? await probeStreams(path, signal) : undefined;
	return {
		path,
		kind,
		iccDescription: text(record, "ProfileDescription"),
		...source,
		subsampled: sampling !== undefined && sampling !== "1 1",
		mimeType,
		...(duration === undefined ? {} : { duration }),
		...(streams === undefined ? {} : { streams }),
		decision: decideFormat({
			mimeType,
			animated,
			hdr: source.hdr !== undefined,
			extension: /\.[^./]+$/.exec(path)?.[0].toLowerCase(),
		}),
	};
};
