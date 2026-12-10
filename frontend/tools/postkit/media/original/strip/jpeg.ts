import { concat, startsWith, text } from "./bytes";
import {
	close,
	colourOf,
	isoOf,
	ISO_PREFIX,
	jfifOf,
	packetsOf,
	parseJpeg,
	payloads,
	pixelsOf,
	segment,
	SOI,
	XMP_PREFIX,
	type JpegImage,
} from "./jpeg-segments";
import {
	mpfPayload,
	MPF_PREFIX,
	PRIMARY_ATTRIBUTE,
	readMpf,
	type MpfImage,
} from "./mpf";
import { EXIF_PREFIX, minimalExif, neededExif } from "./exif";
import {
	announcesUltraHdr,
	describesGainMap,
	gainMapPacket,
	gainMapProperties,
	lacksHeadroom,
	ultraHdrPacket,
} from "./xmp";

const ISO_VERSION_ONLY = ISO_PREFIX.length + 4;

const propertiesOf = (image: JpegImage) =>
	new Map(packetsOf(image).flatMap((xmp) => [...gainMapProperties(xmp)]));

export const isGainMap = (image: JpegImage) =>
	describesGainMap(propertiesOf(image)) ||
	payloads(image, 0xe2, ISO_PREFIX).some((p) => p.length > ISO_VERSION_ONLY);

const cleanGainMap = (image: JpegImage) => {
	const properties = propertiesOf(image);
	const xmp = properties.size
		? [segment(0xe1, concat(text(XMP_PREFIX), gainMapPacket(properties)))]
		: [];
	return close([
		...jfifOf(image),
		...xmp,
		...isoOf(image),
		...colourOf(image),
		...pixelsOf(image),
	]);
};

const listed = (bytes: Uint8Array, primary: JpegImage): MpfImage[] => {
	const mpf = primary.segments.find(
		(s) => s.marker === 0xe2 && startsWith(s.payload, MPF_PREFIX),
	);
	if (!mpf) return [];
	const base = mpf.payload.byteOffset - bytes.byteOffset + MPF_PREFIX.length;
	return readMpf(mpf.payload)
		.filter(({ offset }) => offset > 0)
		.map((image) => ({ ...image, offset: image.offset + base }));
};

const beginsJpeg = (bytes: Uint8Array, at: number) =>
	bytes[at] === 0xff && bytes[at + 1] === SOI && bytes[at + 2] === 0xff;

export const gainMapsIn = (bytes: Uint8Array, primary: JpegImage) => {
	const entries = listed(bytes, primary);
	if (!entries.length && beginsJpeg(bytes, primary.end))
		entries.push({ attribute: 0, size: 0, offset: primary.end });
	return entries
		.filter(({ offset }) => beginsJpeg(bytes, offset))
		.map(({ attribute, offset }) => ({
			attribute,
			image: parseJpeg(bytes, offset),
		}))
		.filter(({ image }) => isGainMap(image));
};

export const stripJpeg = (bytes: Uint8Array) => {
	const primary = parseJpeg(bytes);
	const found = gainMapsIn(bytes, primary);
	const maps = found.map(({ attribute, image }) => ({
		attribute,
		bytes: cleanGainMap(image),
	}));
	const needed = neededExif(payloads(primary, 0xe1, EXIF_PREFIX)[0]);
	const tiff = minimalExif({
		...needed,
		apple: found.some(({ image }) => lacksHeadroom(propertiesOf(image)))
			? needed.apple
			: null,
	});
	const exif = tiff ? [segment(0xe1, concat(text(EXIF_PREFIX), tiff))] : [];
	const ultraHdr =
		maps.length && packetsOf(primary).some(announcesUltraHdr)
			? [
					segment(
						0xe1,
						concat(text(XMP_PREFIX), ultraHdrPacket(maps[0].bytes.length)),
					),
				]
			: [];
	const lead = [...jfifOf(primary, maps.length > 0), ...exif, ...ultraHdr];
	const tail = [
		...(maps.length ? isoOf(primary) : []),
		...colourOf(primary),
		...pixelsOf(primary),
	];
	if (!maps.length) return close([...lead, ...tail]);
	const assemble = (images: MpfImage[]) =>
		close([...lead, segment(0xe2, mpfPayload(images)), ...tail]);
	const entries = (size: number, base: number) => {
		let offset = size - base;
		return [
			{ attribute: PRIMARY_ATTRIBUTE, size, offset: 0 },
			...maps.map((map) => {
				const entry = {
					attribute: map.attribute,
					size: map.bytes.length,
					offset,
				};
				offset += map.bytes.length;
				return entry;
			}),
		];
	};
	const base = 2 + concat(...lead).length + 4 + MPF_PREFIX.length;
	const { length } = assemble(entries(0, 0));
	return concat(assemble(entries(length, base)), ...maps.map((m) => m.bytes));
};
