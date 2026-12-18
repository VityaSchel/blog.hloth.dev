import { viewOf } from "./bytes";
import { OriginalRefused } from "./refused";

const KEPT = new Set([
	254, 256, 257, 258, 259, 262, 266, 273, 274, 277, 278, 279, 284, 292, 293,
	301, 317, 318, 319, 320, 322, 323, 324, 325, 338, 339, 340, 341, 347, 529,
	530, 531, 532, 34675,
]);
const PIXELS = [
	[273, 279],
	[324, 325],
];
const SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

type Entry = { tag: number; at: number; length: number; values: number[] };

export const stripTiff = (bytes: Uint8Array) => {
	const view = viewOf(bytes);
	const little = view.getUint16(0) === 0x4949;
	const start = view.getUint32(4, little);
	const count = view.getUint16(start, little);
	const entries = Array.from({ length: count }, (_, index): Entry => {
		const at = start + 2 + index * 12;
		const type = view.getUint16(at + 2, little);
		const amount = view.getUint32(at + 4, little);
		const size = SIZES[type] ?? 0;
		const tag = view.getUint16(at, little);
		const from = size * amount > 4 ? view.getUint32(at + 8, little) : at + 8;
		const values = PIXELS.flat().includes(tag)
			? Array.from({ length: amount }, (__, n) =>
					size === 2
						? view.getUint16(from + n * 2, little)
						: view.getUint32(from + n * 4, little),
				)
			: [];
		return { tag, at: from, length: size * amount, values };
	});
	if (entries.some(({ tag }) => tag === 50706))
		throw new OriginalRefused("This TIFF is a camera raw file.");
	const output = new Uint8Array(bytes.length);
	const keep = (from: number, length: number) =>
		output.set(bytes.subarray(from, from + length), from);
	const kept = entries.flatMap((entry, index) =>
		KEPT.has(entry.tag) ? [{ entry, index }] : [],
	);
	keep(0, 8);
	viewOf(output).setUint16(start, kept.length, little);
	kept.forEach(({ entry, index }, slot) => {
		const from = start + 2 + index * 12;
		output.set(bytes.subarray(from, from + 12), start + 2 + slot * 12);
		if (entry.length > 4) keep(entry.at, entry.length);
	});
	for (const [offsets, lengths] of PIXELS) {
		const [at, size] = [offsets, lengths].map(
			(tag) => entries.find((entry) => entry.tag === tag)?.values ?? [],
		);
		at.forEach((offset, index) => keep(offset, size[index] ?? 0));
	}
	return output;
};
