import type { Box, BoxReader } from "./isobmff";

export type Field = { at: number; size: number };

type Extent = { offset: number; length: number };

export type Location = {
	id: number;
	method: number;
	base: number;
	extents: Extent[];
};

export type PlacedLocation = Omit<Location, "extents"> & {
	baseField: Field;
	extents: (Extent & { offsetField: Field })[];
};

type Association = { essential: boolean; index: number };

export type AssociationEntry = { id: number; associations: Association[] };

export type PlacedAssociationEntry = AssociationEntry & {
	countAt: number;
	end: number;
};

export type Associations = {
	version: number;
	flags: number;
	entries: AssociationEntry[];
};

export type PlacedAssociations = Omit<Associations, "entries"> & {
	entries: PlacedAssociationEntry[];
};

const nibbles = (value: number) => [value >> 4, value & 0x0f] as const;

export const placeLocations = (
	reader: BoxReader,
	iloc: Box,
): PlacedLocation[] => {
	const version = reader.u8(iloc.payload);
	let cursor = iloc.payload + 4;
	const [offsetSize, lengthSize] = nibbles(reader.u8(cursor++));
	const [baseSize, indexSize] = nibbles(reader.u8(cursor++));
	const wide = version === 2;
	const count = wide ? reader.u32(cursor) : reader.u16(cursor);
	cursor += wide ? 4 : 2;
	const locations: PlacedLocation[] = [];
	for (let item = 0; item < count; item++) {
		const id = wide ? reader.u32(cursor) : reader.u16(cursor);
		cursor += wide ? 4 : 2;
		const method = version === 0 ? 0 : reader.u16(cursor) & 0x0f;
		cursor += (version === 0 ? 0 : 2) + 2;
		const baseField = { at: cursor, size: baseSize };
		const base = reader.uint(cursor, baseSize);
		cursor += baseSize;
		const extentCount = reader.u16(cursor);
		cursor += 2;
		const extents: PlacedLocation["extents"] = [];
		for (let index = 0; index < extentCount; index++) {
			cursor += version === 0 ? 0 : indexSize;
			const offsetField = { at: cursor, size: offsetSize };
			const offset = reader.uint(cursor, offsetSize);
			const length = reader.uint(cursor + offsetSize, lengthSize);
			cursor += offsetSize + lengthSize;
			extents.push({ offset, length, offsetField });
		}
		locations.push({ id, method, base, baseField, extents });
	}
	return locations;
};

export const parseLocations = (reader: BoxReader, iloc: Box): Location[] =>
	placeLocations(reader, iloc);

export const placeAssociations = (
	reader: BoxReader,
	ipma: Box,
): PlacedAssociations => {
	const version = reader.u8(ipma.payload);
	const flags = reader.u32(ipma.payload) & 0xffffff;
	const count = reader.u32(ipma.payload + 4);
	let cursor = ipma.payload + 8;
	const entries: PlacedAssociationEntry[] = [];
	for (let entry = 0; entry < count; entry++) {
		const id = version < 1 ? reader.u16(cursor) : reader.u32(cursor);
		cursor += version < 1 ? 2 : 4;
		const countAt = cursor;
		const total = reader.u8(cursor++);
		const associations: Association[] = [];
		for (let index = 0; index < total; index++) {
			const wideIndex = (flags & 1) === 1;
			const raw = wideIndex ? reader.u16(cursor) : reader.u8(cursor);
			cursor += wideIndex ? 2 : 1;
			const bits = wideIndex ? 15 : 7;
			associations.push({
				essential: raw >> bits === 1,
				index: raw & ((1 << bits) - 1),
			});
		}
		entries.push({ id, associations, countAt, end: cursor });
	}
	return { version, flags, entries };
};

export const parseAssociations = (reader: BoxReader, ipma: Box): Associations =>
	placeAssociations(reader, ipma);
