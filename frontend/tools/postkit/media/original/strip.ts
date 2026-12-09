import { rename, rm } from "node:fs/promises";
import path from "node:path";
import { run } from "../toolchain";
import { isFinding } from "../verify";
import { formatOf } from "./formats";

export class OriginalRefused extends Error {}

type Record = { [key: string]: unknown };

const KEPT_FAMILIES = new Set([
	"SourceFile",
	"File",
	"System",
	"ExifTool",
	"Composite",
	"ICC_Profile",
	"MPF",
]);

const DROPPED_FAMILIES = new Set(["IPTC", "Photoshop", "JUMBF", "C2PA"]);

const DROPPED_GROUPS = new Set(["GPS", "IFD1"]);

const TRAILERS = new Set(["Samsung"]);

const HDR_XMP = new Set([
	"XMP-x",
	"XMP-GContainer",
	"XMP-Container",
	"XMP-Item",
	"XMP-hdrgm",
	"XMP-apdi",
	"XMP-HDRGainMap",
]);

const groupsOf = (key: string) => {
	const parts = key.split(":");
	return { family0: parts[0], family1: parts.at(-2) ?? "", tag: parts.at(-1) };
};

const deletion = (key: string, raw: unknown): string | null => {
	if (!key.includes(":")) return null;
	const { family0, family1, tag } = groupsOf(key);
	if (family0 === "File" && tag === "Comment") return "-File:Comment=";
	if (KEPT_FAMILIES.has(family0)) return null;
	if (DROPPED_FAMILIES.has(family0)) return `-${family0}:all=`;
	if (DROPPED_GROUPS.has(family1)) return `-${family1}:all=`;
	if (family0 === "XMP" && !HDR_XMP.has(family1)) return `-${family1}:all=`;
	if (!isFinding(key, raw)) return null;
	if (TRAILERS.has(family1)) return "-Trailer:all=";
	return family0 === "MakerNotes" ? "-MakerNotes:all=" : `-${family1}:${tag}=`;
};

export const stripArguments = (record: Record) => [
	...new Set(
		Object.entries(record)
			.map(([key, raw]) => deletion(key, raw))
			.filter((argument): argument is string => argument !== null),
	),
];

export const readTags = async (file: string): Promise<Record> => {
	const { stdout, stderr, code } = await run([
		"exiftool",
		"-j",
		"-G0:1",
		"-a",
		"-u",
		file,
	]);
	if (code !== 0)
		throw new OriginalRefused(
			`exiftool can't read this file: ${stderr.trim()}`,
		);
	return (JSON.parse(stdout)[0] ?? {}) as Record;
};

const rewrite = async (source: string, target: string, args: string[]) => {
	const attempt = (extra: string[]) =>
		run(["exiftool", "-q", ...extra, "-o", target, ...args, source]);
	let result = await attempt([]);
	if (result.code !== 0 && result.stderr.includes("[minor]")) {
		await rm(target, { force: true });
		result = await attempt(["-m"]);
	}
	if (result.code === 0) return;
	await rm(target, { force: true });
	const format = formatOf(source)?.name ?? "this format";
	throw new OriginalRefused(
		`exiftool can't rewrite ${format} metadata without re-encoding: ${result.stderr.trim()}`,
	);
};

export type Stripped = { removed: string[] };

export const stripCopy = async (
	source: string,
	target: string,
): Promise<Stripped> => {
	const args = stripArguments(await readTags(source));
	await rewrite(source, target, args);
	const left = stripArguments(await readTags(target));
	if (left.length) {
		const staged = path.join(
			path.dirname(target),
			`again-${path.basename(target)}`,
		);
		await rewrite(target, staged, left);
		await rename(staged, target);
	}
	return { removed: [...args, ...left] };
};
