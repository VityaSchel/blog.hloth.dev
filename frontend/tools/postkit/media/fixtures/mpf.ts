const MPF_HEADER_OFFSET = 2 + 4 + 4;
const ENTRY_COUNT = 3;
const IFD_LENGTH = 2 + ENTRY_COUNT * 12 + 4;
const ENTRIES_OFFSET = 8 + IFD_LENGTH;
const IMAGE_COUNT = 2;
const PAYLOAD_LENGTH = ENTRIES_OFFSET + IMAGE_COUNT * 16;
const SEGMENT_LENGTH = 2 + 2 + 4 + PAYLOAD_LENGTH;
const PRIMARY_BASELINE = 0x030000;
const [UNDEFINED, LONG] = [7, 4];

const writeEntry = (
	view: DataView,
	offset: number,
	[tag, type, count, value]: number[],
) => {
	view.setUint16(offset, tag);
	view.setUint16(offset + 2, type);
	view.setUint32(offset + 4, count);
	view.setUint32(offset + 8, value);
};

const mpfSegment = (primaryLength: number, secondaryLength: number) => {
	const segment = new Uint8Array(SEGMENT_LENGTH);
	const view = new DataView(segment.buffer);
	view.setUint16(0, 0xffe2);
	view.setUint16(2, SEGMENT_LENGTH - 2);
	segment.set(new TextEncoder().encode("MPF\0"), 4);
	const tiff = new DataView(segment.buffer, 8);
	tiff.setUint32(0, 0x4d4d002a);
	tiff.setUint32(4, 8);
	tiff.setUint16(8, ENTRY_COUNT);
	const version = new DataView(
		new TextEncoder().encode("0100").buffer,
	).getUint32(0);
	writeEntry(tiff, 10, [0xb000, UNDEFINED, 4, version]);
	writeEntry(tiff, 22, [0xb001, LONG, 1, IMAGE_COUNT]);
	writeEntry(tiff, 34, [0xb002, UNDEFINED, IMAGE_COUNT * 16, ENTRIES_OFFSET]);
	tiff.setUint32(46, 0);
	const total = primaryLength + SEGMENT_LENGTH;
	tiff.setUint32(ENTRIES_OFFSET, PRIMARY_BASELINE);
	tiff.setUint32(ENTRIES_OFFSET + 4, total);
	tiff.setUint32(ENTRIES_OFFSET + 16 + 4, secondaryLength);
	tiff.setUint32(ENTRIES_OFFSET + 16 + 8, total - MPF_HEADER_OFFSET);
	return segment;
};

export const withMpf = (primary: Uint8Array, secondary: Uint8Array) => {
	if (primary[0] !== 0xff || primary[1] !== 0xd8)
		throw new Error("postkit: primary image is not a JPEG");
	const segment = mpfSegment(primary.length, secondary.length);
	const output = new Uint8Array(
		primary.length + segment.length + secondary.length,
	);
	output.set(primary.subarray(0, 2), 0);
	output.set(segment, 2);
	output.set(primary.subarray(2), 2 + segment.length);
	output.set(secondary, primary.length + segment.length);
	return output;
};
