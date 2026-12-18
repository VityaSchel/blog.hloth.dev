import { BoxReader, type Box } from "$lib/hdr/isobmff";
import {
	altr,
	box,
	concat,
	fullBox,
	fourcc,
	grpl,
	i32,
	iinf,
	infe,
	iref,
	u16,
	u32,
	u8,
} from "./boxes";
import {
	parseAssociations,
	parseLocations,
	type Location,
} from "$lib/hdr/item-boxes";
import { raw, writeAssociations, writeLocations } from "./meta-parts";

export const toneMapPayload = (alternate: [number, number] = [1, 1]) =>
	concat(
		u8(0),
		u16(0),
		u16(0),
		u8(0x40),
		...[0, 1, ...alternate].map(u32),
		...[0, 1, 1, 1, 1, 1, 1, 64, 1, 64].map(i32),
	);

const only = (boxes: Box[], type: string): Box => {
	const found = boxes.find((candidate) => candidate.type === type);
	if (!found) throw new Error(`source AVIF has no ${type} box`);
	return found;
};

type Ids = { base: number; gainMap: number; toneMap: number; group: number };

const itemInfo = (reader: BoxReader, list: Box, ids: Ids) => {
	const first = list.payload + (reader.u8(list.payload) === 0 ? 6 : 8);
	const entries: Uint8Array[] = reader
		.children(first, list.end)
		.map((entry) => raw(reader, entry));
	entries.push(infe(ids.gainMap, "av01", 1), infe(ids.toneMap, "tmap"));
	return iinf(...entries);
};

const properties = (reader: BoxReader, iprp: Box, ids: Ids) => {
	const boxes = reader.children(iprp.payload, iprp.end);
	const ipco = only(boxes, "ipco");
	const ipma = only(boxes, "ipma");
	const types = reader
		.children(ipco.payload, ipco.end)
		.map((entry) => entry.type);
	const associations = parseAssociations(reader, ipma);
	const base = associations.entries.find((entry) => entry.id === ids.base);
	if (!base) throw new Error("primary item has no properties");
	associations.entries.push(
		{ id: ids.gainMap, associations: base.associations },
		{
			id: ids.toneMap,
			associations: base.associations.filter(
				({ index }) => types[index - 1] === "ispe",
			),
		},
	);
	return box("iprp", raw(reader, ipco), writeAssociations(associations));
};

const buildMeta = (
	reader: BoxReader,
	meta: Box,
	locations: Location[],
	shift: number,
	ids: Ids,
	alternate: [number, number],
) => {
	const children = reader.children(meta.payload + 4, meta.end);
	const payload = toneMapPayload(alternate);
	const idat = children.find((child) => child.type === "idat");
	const idatBytes = idat
		? reader.bytes.slice(idat.payload, idat.end)
		: new Uint8Array();
	const extended: Location[] = [
		...locations,
		{
			...locations.find((location) => location.id === ids.base)!,
			id: ids.gainMap,
		},
		{
			id: ids.toneMap,
			method: 1,
			base: 0,
			extents: [{ offset: idatBytes.length, length: payload.length }],
		},
	];
	const parts = children.flatMap((child) => {
		if (child.type === "iloc") return [writeLocations(extended, shift)];
		if (child.type === "iinf") return [itemInfo(reader, child, ids)];
		if (child.type === "iprp") return [properties(reader, child, ids)];
		if (child.type === "idat") return [];
		return [raw(reader, child)];
	});
	return fullBox(
		"meta",
		0,
		0,
		...parts,
		iref(ids.toneMap, ids.base, ids.gainMap),
		grpl(altr(ids.group, ids.toneMap, ids.base)),
		box("idat", idatBytes, payload),
	);
};

export const injectGainMap = (
	source: Uint8Array,
	alternate: [number, number] = [1, 1],
): Uint8Array => {
	const reader = new BoxReader(source);
	const top = reader.children(0, source.length);
	const [ftyp, meta] = top;
	if (ftyp?.type !== "ftyp" || meta?.type !== "meta")
		throw new Error("expected ftyp then meta");
	const children = reader.children(meta.payload + 4, meta.end);
	if (children.some((child) => child.type === "iref"))
		throw new Error("source AVIF already has iref");
	const locations = parseLocations(reader, only(children, "iloc"));
	const base = reader.u16(only(children, "pitm").payload + 4);
	const highest = Math.max(...locations.map((location) => location.id));
	const ids = {
		base,
		gainMap: highest + 1,
		toneMap: highest + 2,
		group: highest + 3,
	};
	const newFtyp = box("ftyp", raw(reader, ftyp).subarray(8), fourcc("tmap"));
	const draft = buildMeta(reader, meta, locations, 0, ids, alternate);
	const shift = newFtyp.length + draft.length - meta.end;
	const rest = top.slice(2).map((entry) => raw(reader, entry));
	return concat(
		newFtyp,
		buildMeta(reader, meta, locations, shift, ids, alternate),
		...rest,
	);
};
