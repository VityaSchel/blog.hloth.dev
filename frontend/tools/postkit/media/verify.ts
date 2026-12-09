import { DISPLAY_P3_ICC } from "./plan/types";
import { run } from "./toolchain";

type Finding = { tag: string; value: string };

type Verification = {
	path: string;
	clean: boolean;
	findings: Finding[];
};

export type VerifyRules = {
	anyProfile?: boolean;
	xmpByTag?: boolean;
	embedded?: boolean;
};

const RISKY_TAG =
	/date|time|gps|serial|owner|artist|copyright|comment|make|model|software|encoder|creator|author|location|lens|camera|host|user|device|writingapp/i;

const STRUCTURAL_TAGS = new Set([
	"SourceFile",
	"ExifToolVersion",
	"TimecodeScale",
	"TimeScale",
	"MediaTimeScale",
	"MovieHeaderVersion",
	"MediaHeaderVersion",
	"TrackHeaderVersion",
	"HandlerType",
	"HandlerDescription",
	"MediaDuration",
	"Duration",
	"MajorBrand",
	"MinorVersion",
	"CompatibleBrands",
	"HandlerVendorID",
	"PreferredRate",
	"PreferredVolume",
	"MatrixStructure",
	"NextTrackID",
]);

const STRUCTURAL_PATTERN =
	/^(CompositionTimeToSample|TimeToSample|SampleTo|SyncSample|SampleSize|ChunkOffset|VideoFrameRate|AvgBitrate|ImageSize|Megapixels|Rotation)/;

const EMPTY_VALUE = /^[\s0.:%-]*(s|ms)?$|^undef$/;

const FFMPEG_IDENTIFIER = /^(Lavf|Lavc\b)/;

const XMP_MARKER = "http://ns.adobe.com/xap";

const EMBEDDED_MARKERS = ["jumbf", "c2pa", XMP_MARKER];

const DOCUMENT = /^Doc[\d-]+:/;

const FILESYSTEM_GROUP = /^(System|File|ExifTool):/;

const ICC_GROUP = /^ICC[-_]/;

const shippedProfileId = Bun.file(DISPLAY_P3_ICC)
	.bytes()
	.then((icc) => Buffer.from(icc.subarray(84, 100)).toString("hex"));

const tagName = (key: string) => key.slice(key.lastIndexOf(":") + 1);

export const isFinding = (key: string, raw: unknown, keptProfile = false) => {
	const group = key.replace(DOCUMENT, "");
	const tag = tagName(key);
	const value = String(raw);
	if (FILESYSTEM_GROUP.test(group)) return false;
	if (keptProfile && ICC_GROUP.test(group)) return false;
	if (STRUCTURAL_TAGS.has(tag) || STRUCTURAL_PATTERN.test(tag)) return false;
	if (EMPTY_VALUE.test(value) || FFMPEG_IDENTIFIER.test(value)) return false;
	return RISKY_TAG.test(tag);
};

const exiftoolArguments = (path: string, rules: VerifyRules) =>
	rules.embedded
		? ["exiftool", "-j", "-ee", "-G3:1", "-a", "-u", path]
		: ["exiftool", "-j", "-G1", "-a", "-u", path];

export const verify = async (
	path: string,
	rules: VerifyRules = {},
): Promise<Verification> => {
	const metadata = await run(exiftoolArguments(path, rules));
	const findings: Finding[] = [];
	if (metadata.code !== 0)
		findings.push({
			tag: "exiftool",
			value: metadata.stderr.trim() || `exit ${metadata.code}`,
		});
	else {
		const record = JSON.parse(metadata.stdout)[0] ?? {};
		const keptProfile =
			rules.anyProfile === true ||
			record["ICC-header:ProfileID"] === (await shippedProfileId);
		for (const [key, raw] of Object.entries(record))
			if (isFinding(key, raw, keptProfile))
				findings.push({ tag: key, value: String(raw) });
	}
	const head = await Bun.file(path).slice(0, 262144).bytes();
	const haystack = Buffer.from(head).toString("latin1");
	for (const marker of EMBEDDED_MARKERS)
		if (!(rules.xmpByTag && marker === XMP_MARKER) && haystack.includes(marker))
			findings.push({ tag: `embedded:${marker}`, value: "present" });
	return { path, clean: findings.length === 0, findings };
};
