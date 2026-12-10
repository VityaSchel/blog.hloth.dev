import type { BoxReader } from "$lib/hdr/isobmff";
import { concat, text, u32, viewOf } from "./bytes";
import { EXIF_PREFIX, minimalExif, neededExif } from "./exif";
import type { Placed } from "./heif-boxes";
import {
	isAppleGainMap,
	targetsOf,
	type HeifMeta,
	type Item,
} from "./heif-items";
import { OriginalRefused } from "./refused";
import { gainMapPacket, gainMapProperties, lacksHeadroom } from "./xmp";

const XMP = "application/rdf+xml";

export type Note = { item: Item; placed: Placed };

export const dataOf = (
	reader: BoxReader,
	meta: HeifMeta,
	id: number,
): Placed => {
	const location = meta.locations.get(id);
	if (!location || location.method > 1 || (location.method && !meta.idat))
		throw new OriginalRefused(
			"This file stores its picture in an unknown way.",
		);
	const start =
		location.base + (location.method ? (meta.idat?.payload ?? 0) : 0);
	const data = concat(
		...location.extents
			.map(({ offset, length }) => {
				if (!length)
					throw new OriginalRefused(
						"This file has a picture part without size.",
					);
				return reader.complete({
					type: "",
					payload: 0,
					start: start + offset,
					end: start + offset + length,
				});
			})
			.map(({ start: from, end }) => reader.bytes.subarray(from, end)),
	);
	return { id, method: location.method, data };
};

const gainMapXmp = (
	reader: BoxReader,
	meta: HeifMeta,
	kept: Set<number>,
): (Note & { complete: boolean })[] =>
	meta.items
		.filter(
			({ id, contentType }) =>
				contentType === XMP &&
				targetsOf(meta, "cdsc", id).some(
					(target) => kept.has(target) && isAppleGainMap(meta, target),
				),
		)
		.flatMap((item) => {
			const source = dataOf(reader, meta, item.id);
			const properties = gainMapProperties(source.data);
			return properties.size
				? [
						{
							item: { ...item, hidden: true },
							placed: { ...source, data: gainMapPacket(properties) },
							complete: !lacksHeadroom(properties),
						},
					]
				: [];
		});

const appleExif = (reader: BoxReader, meta: HeifMeta): Note[] => {
	const item = meta.items.find(
		({ id, type }) =>
			type === "Exif" && targetsOf(meta, "cdsc", id).includes(meta.primary),
	);
	if (!item) return [];
	const source = dataOf(reader, meta, item.id);
	const { apple } = neededExif(
		source.data.subarray(4 + viewOf(source.data).getUint32(0)),
	);
	const tiff = minimalExif({ orientation: 1, apple });
	if (!tiff) return [];
	const data = concat(u32(EXIF_PREFIX.length), text(EXIF_PREFIX), tiff);
	return [{ item: { ...item, hidden: true }, placed: { ...source, data } }];
};

export const gainMapNotes = (
	reader: BoxReader,
	meta: HeifMeta,
	kept: Set<number>,
): Note[] => {
	if (![...kept].some((id) => isAppleGainMap(meta, id))) return [];
	const xmp = gainMapXmp(reader, meta, kept);
	return xmp.length && xmp.every(({ complete }) => complete)
		? xmp
		: [...xmp, ...appleExif(reader, meta)];
};
