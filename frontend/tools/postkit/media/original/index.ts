import { existsSync } from "node:fs";
import {
	copyFile,
	mkdir,
	mkdtemp,
	readFile,
	rename,
	rm,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { verify } from "../verify";
import {
	formatOf,
	isOriginalFormat,
	ORIGINAL_RULES,
	originalName,
} from "./formats";
import { differences, pixelReport, type PixelReport } from "./pixels";
import { OriginalRefused, stripCopy } from "./strip";
import { originalFacts, type OriginalFacts } from "./store";

export { OriginalRefused } from "./strip";
export { originalFacts, storedOriginal, type OriginalFacts } from "./store";
export {
	ORIGINAL_NAME,
	ORIGINAL_QUERY,
	ORIGINAL_RULES,
	stemOf,
} from "./formats";

export type OriginalProof = {
	removed: string[];
	before: PixelReport;
	after: PixelReport;
};

export type ShippedOriginal = {
	file: string;
	facts: OriginalFacts;
	proof: OriginalProof;
};

const formatName = (file: string) => formatOf(file)?.name ?? "this format";

const PARTS: [RegExp, string][] = [
	[/^image\.pixels|^sharp/, "pixels"],
	[/^streams/, "embedded gain-map bytes"],
	[/GainMap/, "gain map"],
	[/^hdr\./, "HDR rendering"],
	[/icc/, "colour profile"],
	[/^orientation/, "orientation"],
];

const changedParts = (keys: string[]) => [
	...new Set(
		keys.map((key) => PARTS.find(([pattern]) => pattern.test(key))?.[1] ?? key),
	),
];

export const proveCopy = async (source: string, copy: string) => {
	const [before, after] = await Promise.all([
		pixelReport(source),
		pixelReport(copy),
	]).catch((error: Error) => {
		throw new OriginalRefused(
			`macOS can't decode this ${formatName(source)} file, so Postkit can't prove the copy keeps its pixels (${error.message}).`,
		);
	});
	const changed = differences(before, after);
	if (changed.length)
		throw new OriginalRefused(
			`Removing the metadata would change this ${formatName(source)} file's ${changedParts(changed).join(", ")}, so Postkit won't ship it.`,
		);
	const verification = await verify(copy, ORIGINAL_RULES);
	if (!verification.clean)
		throw new OriginalRefused(
			`The ${formatName(source)} copy still carries ${verification.findings.map((finding) => finding.tag).join(", ")}, so Postkit won't ship it.`,
		);
	return { before, after };
};

const sameBytes = async (a: string, b: string) => {
	if (!existsSync(b)) return false;
	const [left, right] = await Promise.all([readFile(a), readFile(b)]);
	return left.equals(right);
};

const moveInto = async (file: string, target: string) => {
	if (await sameBytes(file, target)) return;
	try {
		await rename(file, target);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
		await copyFile(file, target);
	}
};

export const shipOriginal = async (
	source: string,
	directory: string,
	stem: string,
): Promise<ShippedOriginal> => {
	if (!isOriginalFormat(source))
		throw new OriginalRefused(
			`Postkit can't ship ${path.extname(source) || "this file"} as an original: pick a JPEG, PNG, HEIC, HEIF, WebP, AVIF, GIF, TIFF or DNG.`,
		);
	const name = originalName(stem, source);
	const staging = await mkdtemp(path.join(tmpdir(), "postkit-original-"));
	try {
		const copy = path.join(staging, name);
		const { removed } = await stripCopy(source, copy);
		const { before, after } = await proveCopy(source, copy);
		await mkdir(directory, { recursive: true });
		const target = path.join(directory, name);
		await moveInto(copy, target);
		return {
			file: name,
			facts: await originalFacts(target),
			proof: { removed, before, after },
		};
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
};
