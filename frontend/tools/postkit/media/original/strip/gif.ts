import { ascii, concat } from "./bytes";
import { OriginalRefused } from "./refused";

const [EXTENSION, IMAGE, TRAILER] = [0x21, 0x2c, 0x3b];
const [GRAPHIC_CONTROL, APPLICATION] = [0xf9, 0xff];
const RENDERING = new Set(["NETSCAPE2.0", "ANIMEXTS1.0", "ICCRGBG1012"]);

const tableBytes = (flags: number) =>
	flags & 0x80 ? 3 * 2 ** ((flags & 0x07) + 1) : 0;

const afterBlocks = (bytes: Uint8Array, from: number) => {
	let at = from;
	while (bytes[at]) at += bytes[at] + 1;
	if (bytes[at] === undefined)
		throw new OriginalRefused("This GIF is cut short.");
	return at + 1;
};

export const stripGif = (bytes: Uint8Array) => {
	let at = 13 + tableBytes(bytes[10]);
	const parts = [bytes.subarray(0, at)];
	while (bytes[at] !== TRAILER) {
		const kind = bytes[at];
		if (kind !== EXTENSION && kind !== IMAGE)
			throw new OriginalRefused("This GIF's blocks can't be read.");
		const label = bytes[at + 1];
		const end =
			kind === IMAGE
				? afterBlocks(bytes, at + 11 + tableBytes(bytes[at + 9]))
				: afterBlocks(bytes, at + 2);
		const kept =
			kind === IMAGE ||
			label === GRAPHIC_CONTROL ||
			(label === APPLICATION && RENDERING.has(ascii(bytes, at + 3, at + 14)));
		if (kept) parts.push(bytes.subarray(at, end));
		at = end;
	}
	return concat(...parts, new Uint8Array([TRAILER]));
};
