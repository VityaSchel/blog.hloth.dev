import { concat, startsWith, text, u16, u32, viewOf } from "./bytes";

export const MPF_PREFIX = "MPF\0";

const [VERSION, COUNT, ENTRIES] = [0xb000, 0xb001, 0xb002];
const [LONG, UNDEFINED] = [4, 7];
const ENTRY_BYTES = 16;
const DIRECTORY_BYTES = 2 + 3 * 12 + 4;
const ENTRIES_AT = 8 + DIRECTORY_BYTES;

export const PRIMARY_ATTRIBUTE = 0x030000;

export type MpfImage = { attribute: number; size: number; offset: number };

export const readMpf = (payload: Uint8Array): MpfImage[] => {
	if (!startsWith(payload, MPF_PREFIX)) return [];
	const view = viewOf(payload.subarray(MPF_PREFIX.length));
	const little = view.getUint16(0) === 0x4949;
	const directory = view.getUint32(4, little);
	const tags = view.getUint16(directory, little);
	for (let index = 0; index < tags; index++) {
		const tag = directory + 2 + index * 12;
		if (view.getUint16(tag, little) !== ENTRIES) continue;
		const at = view.getUint32(tag + 8, little);
		const count = view.getUint32(tag + 4, little) / ENTRY_BYTES;
		return Array.from({ length: count }, (_, image) => ({
			attribute: view.getUint32(at + image * ENTRY_BYTES, little),
			size: view.getUint32(at + image * ENTRY_BYTES + 4, little),
			offset: view.getUint32(at + image * ENTRY_BYTES + 8, little),
		}));
	}
	return [];
};

export const mpfPayload = (images: MpfImage[]) =>
	concat(
		text(MPF_PREFIX),
		text("MM"),
		u16(42),
		u32(8),
		u16(3),
		u16(VERSION, UNDEFINED),
		u32(4),
		text("0100"),
		u16(COUNT, LONG),
		u32(1, images.length),
		u16(ENTRIES, UNDEFINED),
		u32(images.length * ENTRY_BYTES, ENTRIES_AT, 0),
		...images.map(({ attribute, size, offset }) =>
			u32(attribute, size, offset, 0),
		),
	);
