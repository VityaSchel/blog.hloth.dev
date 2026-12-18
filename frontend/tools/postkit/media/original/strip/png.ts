import { crc32 } from "node:zlib";
import { ascii, concat, text, u32, viewOf } from "./bytes";
import { minimalExif, neededExif } from "./exif";
import { OriginalRefused } from "./refused";

export const PNG_SIGNATURE = new Uint8Array([
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const KEPT = new Set(
	"IHDR PLTE IDAT IEND tRNS gAMA cHRM sRGB cICP mDCV cLLI sBIT bKGD acTL fcTL fdAT".split(
		" ",
	),
);

const isCritical = (type: string) => /^[A-Z]/.test(type);

const chunk = (type: string, data: Uint8Array) => {
	const body = concat(text(type), data);
	return concat(u32(data.length), body, u32(crc32(body)));
};

const renamedProfile = (data: Uint8Array) =>
	concat(text("icc"), data.subarray(data.indexOf(0)));

export const stripPng = (bytes: Uint8Array) => {
	const view = viewOf(bytes);
	const parts: Uint8Array[] = [PNG_SIGNATURE];
	let at = PNG_SIGNATURE.length;
	for (let type = ""; type !== "IEND";) {
		const size = view.getUint32(at);
		type = ascii(bytes, at + 4, at + 8);
		const data = bytes.subarray(at + 8, at + 8 + size);
		const end = at + 12 + size;
		if (end > bytes.length) throw new OriginalRefused("This PNG is cut short.");
		if (KEPT.has(type)) parts.push(bytes.subarray(at, end));
		else if (type === "iCCP") parts.push(chunk(type, renamedProfile(data)));
		else if (type === "eXIf") {
			const exif = minimalExif({ ...neededExif(data), apple: null });
			if (exif) parts.push(chunk(type, exif));
		} else if (isCritical(type))
			throw new OriginalRefused(
				`This PNG has a ${type} chunk that Postkit doesn't know.`,
			);
		at = end;
	}
	return concat(...parts);
};
