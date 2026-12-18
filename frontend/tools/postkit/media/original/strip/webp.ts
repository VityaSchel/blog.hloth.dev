import { ascii, concat, text, viewOf } from "./bytes";
import { minimalExif, neededExif } from "./exif";
import { OriginalRefused } from "./refused";

const FRAME_HEADER = 16;
const [EXIF_FLAG, XMP_FLAG] = [0x08, 0x04];
const PIXELS = new Set(["VP8 ", "VP8L", "ALPH"]);
const KEPT = new Set([...PIXELS, "ANIM", "ICCP"]);

type Chunk = { type: string; data: Uint8Array };

const chunksOf = (bytes: Uint8Array, from: number): Chunk[] => {
	const view = viewOf(bytes);
	const chunks: Chunk[] = [];
	for (let at = from; at + 8 <= bytes.length;) {
		const size = view.getUint32(at + 4, true);
		if (at + 8 + size > bytes.length)
			throw new OriginalRefused("This WebP is cut short.");
		chunks.push({
			type: ascii(bytes, at, at + 4),
			data: bytes.subarray(at + 8, at + 8 + size),
		});
		at += 8 + size + (size % 2);
	}
	return chunks;
};

const sized = (type: string, data: Uint8Array) => {
	const head = new Uint8Array(8);
	head.set(text(type));
	viewOf(head).setUint32(4, data.length, true);
	return concat(head, data, new Uint8Array(data.length % 2));
};

const frame = (data: Uint8Array) =>
	concat(
		data.subarray(0, FRAME_HEADER),
		...chunksOf(data, FRAME_HEADER)
			.filter(({ type }) => PIXELS.has(type))
			.map(({ type, data: pixels }) => sized(type, pixels)),
	);

export const stripWebp = (bytes: Uint8Array) => {
	const declared = viewOf(bytes).getUint32(4, true) + 8;
	const chunks = chunksOf(bytes.subarray(0, declared), 12);
	const exif = minimalExif({
		...neededExif(chunks.find(({ type }) => type === "EXIF")?.data),
		apple: null,
	});
	const parts = chunks.flatMap(({ type, data }) => {
		if (KEPT.has(type)) return [sized(type, data)];
		if (type === "ANMF") return [sized(type, frame(data))];
		if (type !== "VP8X") return [];
		const header = data.slice(0, 10);
		header[0] &= ~(EXIF_FLAG | XMP_FLAG);
		if (exif) header[0] |= EXIF_FLAG;
		return [sized(type, header)];
	});
	if (exif) parts.push(sized("EXIF", exif));
	return sized("RIFF", concat(text("WEBP"), ...parts));
};
