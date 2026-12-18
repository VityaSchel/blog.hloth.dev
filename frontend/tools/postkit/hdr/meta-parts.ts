import type { Box, BoxReader } from "$lib/hdr/isobmff";
import type { Associations, Location } from "$lib/hdr/item-boxes";
import { concat, fullBox, u16, u32, u8, uint } from "./boxes";

export const writeLocations = (locations: Location[], shift: number) =>
	fullBox(
		"iloc",
		1,
		0,
		u8(0x44),
		u8(0x40),
		u16(locations.length),
		...locations.map(({ id, method, base, extents }) =>
			concat(
				u16(id),
				u16(method),
				u16(0),
				u32(method === 0 ? base + shift : base),
				u16(extents.length),
				...extents.map(({ offset, length }) =>
					concat(u32(offset), u32(length)),
				),
			),
		),
	);

export const writeAssociations = ({ version, flags, entries }: Associations) =>
	fullBox(
		"ipma",
		version,
		flags,
		u32(entries.length),
		...entries.map(({ id, associations }) =>
			concat(
				uint(id, version < 1 ? 2 : 4),
				u8(associations.length),
				...associations.map(({ essential, index }) =>
					(flags & 1) === 1
						? u16((essential ? 0x8000 : 0) | index)
						: u8((essential ? 0x80 : 0) | index),
				),
			),
		),
	);

export const raw = (reader: BoxReader, target: Box) =>
	reader.bytes.slice(target.start, target.end);
