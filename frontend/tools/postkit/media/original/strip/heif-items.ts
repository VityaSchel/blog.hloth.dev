import {
	parseAssociations,
	parseLocations,
	type Associations,
	type Location,
} from "$lib/hdr/item-boxes";
import type { Box, BoxReader } from "$lib/hdr/isobmff";
import { ascii } from "./bytes";
import { OriginalRefused } from "./refused";

export type Item = {
	id: number;
	type: string;
	hidden: boolean;
	contentType: string;
};
export type Reference = { type: string; from: number; to: number[] };
export type Property = { type: string; bytes: Uint8Array };
export type HeifMeta = {
	primary: number;
	items: Item[];
	references: Reference[];
	properties: Property[];
	associations: Associations;
	locations: Map<number, Location>;
	groups: Uint8Array[];
	idat: Box | undefined;
};

const readId = (reader: BoxReader, at: number, wide: boolean) =>
	wide ? reader.u32(at) : reader.u16(at);

const readItem = (reader: BoxReader, infe: Box): Item => {
	const version = reader.u8(infe.payload);
	if (version < 2)
		throw new OriginalRefused("This HEIF uses an item list that is too old.");
	const wide = version > 2;
	const typeAt = infe.payload + (wide ? 10 : 8);
	const [, contentType = ""] = ascii(reader.bytes, typeAt + 4, infe.end).split(
		"\0",
	);
	return {
		id: readId(reader, infe.payload + 4, wide),
		type: reader.fourcc(typeAt),
		hidden: (reader.u32(infe.payload) & 1) === 1,
		contentType,
	};
};

const readReferences = (reader: BoxReader, iref: Box): Reference[] => {
	const wide = reader.u8(iref.payload) > 0;
	const size = wide ? 4 : 2;
	return reader.children(iref.payload + 4, iref.end).map((box) => ({
		type: box.type,
		from: readId(reader, box.payload, wide),
		to: Array.from({ length: reader.u16(box.payload + size) }, (_, index) =>
			readId(reader, box.payload + size + 2 + index * size, wide),
		),
	}));
};

export const readMeta = (reader: BoxReader, meta: Box): HeifMeta => {
	const boxes = reader.children(meta.payload + 4, meta.end);
	const find = (type: string) => boxes.find((box) => box.type === type);
	const need = (type: string) => {
		const box = find(type);
		if (!box)
			throw new OriginalRefused(`This HEIF has no ${type} box to read.`);
		return box;
	};
	const pitm = need("pitm");
	const iinf = need("iinf");
	const iprp = need("iprp");
	const iref = find("iref");
	const grpl = find("grpl");
	const shared = reader.children(iprp.payload, iprp.end);
	const ipco = shared.find(({ type }) => type === "ipco");
	const ipma = shared.filter(({ type }) => type === "ipma");
	if (!ipco || !ipma.length)
		throw new OriginalRefused("This HEIF has no picture properties.");
	const tables = ipma.map((box) => parseAssociations(reader, box));
	return {
		primary: readId(reader, pitm.payload + 4, reader.u8(pitm.payload) > 0),
		items: reader
			.children(
				iinf.payload + (reader.u8(iinf.payload) === 0 ? 6 : 8),
				iinf.end,
			)
			.map((infe) => readItem(reader, infe)),
		references: iref ? readReferences(reader, iref) : [],
		properties: reader
			.children(ipco.payload, ipco.end)
			.map(({ type, start, end }) => ({
				type,
				bytes: reader.bytes.subarray(start, end),
			})),
		associations: {
			...tables[0],
			entries: tables.flatMap(({ entries }) => entries),
		},
		locations: new Map(
			parseLocations(reader, need("iloc")).map((entry) => [entry.id, entry]),
		),
		groups: grpl
			? reader
					.children(grpl.payload, grpl.end)
					.filter(({ type }) => type === "altr")
					.map(({ start, end }) => reader.bytes.subarray(start, end))
			: [],
		idat: find("idat"),
	};
};

export const auxiliaryOf = (meta: HeifMeta, id: number) => {
	const entry = meta.associations.entries.find((item) => item.id === id);
	const aux = entry?.associations
		.map(({ index }) => meta.properties[index - 1])
		.find((property) => property?.type === "auxC");
	return aux ? ascii(aux.bytes, 12) : "";
};

export const targetsOf = (meta: HeifMeta, type: string, from: number) =>
	meta.references
		.filter((reference) => reference.type === type && reference.from === from)
		.flatMap(({ to }) => to);

const GAIN_MAP = /^urn:com:apple:photo:2020:aux:hdrgainmap\0/;

export const isAppleGainMap = (meta: HeifMeta, id: number) =>
	GAIN_MAP.test(auxiliaryOf(meta, id));
