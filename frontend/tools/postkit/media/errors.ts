import { isCanceled } from "./cancel";
import { Rejected } from "./progress";

export type FriendlyError = { message: string; detail: string; retry: boolean };

const DOCTOR = "Run `bun run postkit doctor` to see what's missing.";

type Rule = {
	pattern: RegExp;
	describe: (match: RegExpExecArray) => string;
	retry: boolean;
};

const RULES: Rule[] = [
	{
		pattern: /postkit: step ceiling: (.+) ran past (\S+) s/,
		describe: ([, step, seconds]) =>
			`The converter stopped responding (the ${step} step took over ${seconds} s), so it was stopped. Retry, or choose another file.`,
		retry: true,
	},
	{
		pattern: /ENAMETOOLONG/,
		describe: () =>
			"The file name is too long to save. Rename the file to something shorter and add it again.",
		retry: false,
	},
	{
		pattern: /ENOSPC/,
		describe: () => "The disk is full. Free some space, then retry.",
		retry: true,
	},
	{
		pattern: /EACCES|EPERM|EROFS/,
		describe: () =>
			"Postkit isn't allowed to write to the post folder. Check its permissions, then retry.",
		retry: true,
	},
	{
		pattern: /postkit: (\S+) exited 127|ENOENT|not on PATH/,
		describe: (match) =>
			`A media tool${match[1] ? ` (${match[1]})` : ""} isn't installed. ${DOCTOR}`,
		retry: true,
	},
	{
		pattern: /swiftc could not build/,
		describe: () => `The HDR helper couldn't be built. ${DOCTOR}`,
		retry: true,
	},
	{
		pattern:
			/exiftool exited|Unknown file type|File format error|Premature end of JPEG|Corrupt JPEG data|Not a JPEG file|improper image header|insufficient image data/,
		describe: () =>
			"This file couldn't be read. It may be damaged or not an image.",
		retry: false,
	},
	{
		pattern:
			/postkit: ffmpeg exited 183|Invalid data found when processing input|moov atom not found|Expected \d+ bytes; found \d+ bytes|unexpected end-of-file|CRC error|corrupt image/,
		describe: () =>
			"This file couldn't be read. It looks damaged or cut short. Export it again and add the new copy.",
		retry: false,
	},
	{
		pattern: /postkit: output does not decode/,
		describe: () =>
			"The converted image didn't decode, so it wasn't added. Export the photo as JPEG or PNG and add it again.",
		retry: false,
	},
	{
		pattern: /hdr-pair (?:probe )?exited|cannot decode|unsupported:/,
		describe: () =>
			"macOS couldn't decode this image. Try exporting it as JPEG or PNG.",
		retry: false,
	},
	{
		pattern: /postkit: gain map lost/,
		describe: () =>
			"Couldn't keep the HDR gain map, so the image wasn't added. Export it again as HEIC or JPEG and add that.",
		retry: false,
	},
	{
		pattern: /refusing to keep output with metadata/,
		describe: () =>
			"The converted file still carried private metadata, so it was discarded.",
		retry: false,
	},
	{
		pattern: /no decode delegate/,
		describe: () =>
			"ImageMagick can't read this format here. Export it as JPEG or PNG and try again.",
		retry: false,
	},
];

const NOISE =
	/unable to load module|^(?:ffmpeg|ffprobe) version|^built with|^configuration:|^lib\w+\s+\d/;

const toolLine = (text: string) =>
	text
		.split("\n")
		.slice(1)
		.map((line) => line.trim())
		.filter((line) => line && !NOISE.test(line))
		.at(-1);

const PATH = /(?:\/[^\s/'"]+){2,}/g;

const withoutPaths = (line: string) =>
	line.replace(PATH, (found) => `…/${found.slice(found.lastIndexOf("/") + 1)}`);

export const friendlyError = (error: unknown): FriendlyError => {
	const detail = (error instanceof Error ? error.message : String(error))
		.trim()
		.slice(0, 2000);
	if (isCanceled(error))
		return { message: "Upload canceled.", detail, retry: true };
	if (error instanceof Rejected)
		return {
			message: error.message,
			detail: error.detail ?? detail,
			retry: false,
		};
	for (const { pattern, describe, retry } of RULES) {
		const match = pattern.exec(detail);
		if (match) return { message: describe(match), detail, retry };
	}
	const line = withoutPaths(toolLine(detail) ?? detail.split("\n")[0]);
	return {
		message: `Conversion failed: ${line.slice(0, 160)}`,
		detail,
		retry: true,
	};
};
