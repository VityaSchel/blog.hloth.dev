import { BoxReader, TruncatedBox, type Box } from "$lib/hdr/isobmff";
import {
	placeAssociations,
	placeLocations,
	type Field,
	type PlacedAssociationEntry,
	type PlacedLocation,
} from "$lib/hdr/item-boxes";
import { DISPLAY_P3_ICC } from "./display-p3-icc";

const DISPLAY_P3_PRIMARIES = 12;
const SRGB_TRANSFER = 13;
const PATCHABLE_TOP_LEVEL = new Set(["ftyp", "meta", "mdat", "free", "skip"]);
const MAX_ASSOCIATIONS = 255;

export type Nclx = {
	primaries: number;
	transfer: number;
	matrix: number;
	fullRange: boolean;
};

export type AvifColour = { nclx: Nclx | null; icc: boolean };

type Layout = {
	meta: Box;
	iloc: Box;
	iprp: Box;
	ipco: Box;
	ipma: Box;
	properties: Box[];
	locations: PlacedLocation[];
	primary: PlacedAssociationEntry;
	wideIndex: boolean;
	colour: AvifColour;
};

type Insertion = { at: number; data: Uint8Array };

const within = (reader: BoxReader, parent: Box, start: number): Box[] => {
	const boxes = reader.children(start, parent.end);
	if (boxes.some((box) => box.end > parent.end))
		throw new RangeError(`${parent.type} overflows`);
	return boxes;
};

const only = (boxes: Box[], type: string): Box | null => {
	const matches = boxes.filter((box) => box.type === type);
	return matches.length === 1 ? matches[0] : null;
};

const hasPlainSize = (reader: BoxReader, box: Box) =>
	reader.u32(box.start) === box.end - box.start;

const isAvif = (reader: BoxReader, ftyp: Box) => {
	for (let offset = ftyp.payload; offset + 4 <= ftyp.end; offset += 4)
		if (offset !== ftyp.payload + 4 && reader.fourcc(offset) === "avif")
			return true;
	return false;
};

const colourOfEntry = (
	reader: BoxReader,
	properties: Box[],
	entry: PlacedAssociationEntry,
): AvifColour => {
	const colour: AvifColour = { nclx: null, icc: false };
	for (const { index } of entry.associations) {
		const property = properties[index - 1];
		if (property?.type !== "colr") continue;
		const kind = reader.fourcc(property.payload);
		if (kind === "prof" || kind === "rICC") colour.icc = true;
		if (kind === "nclx")
			colour.nclx = {
				primaries: reader.u16(property.payload + 4),
				transfer: reader.u16(property.payload + 6),
				matrix: reader.u16(property.payload + 8),
				fullRange: (reader.u8(property.payload + 10) & 0x80) !== 0,
			};
	}
	return colour;
};

const layoutOf = (bytes: Uint8Array): Layout | null => {
	const reader = new BoxReader(bytes);
	const ftyp = reader.complete(reader.header(0, reader.length));
	if (ftyp.type !== "ftyp" || !isAvif(reader, ftyp)) return null;
	const top = reader
		.children(0, reader.length)
		.map((box) => reader.complete(box));
	if (top.some((box) => !PATCHABLE_TOP_LEVEL.has(box.type))) return null;
	const meta = only(top, "meta");
	if (!meta) return null;
	const inMeta = within(reader, meta, meta.payload + 4);
	const pitm = only(inMeta, "pitm");
	const iloc = only(inMeta, "iloc");
	const iprp = only(inMeta, "iprp");
	if (!pitm || !iloc || !iprp) return null;
	const inIprp = within(reader, iprp, iprp.payload);
	const ipco = only(inIprp, "ipco");
	const ipma = only(inIprp, "ipma");
	if (!ipco || !ipma) return null;
	if (![meta, iprp, ipco, ipma].every((box) => hasPlainSize(reader, box)))
		return null;
	const properties = within(reader, ipco, ipco.payload);
	const primaryId =
		reader.u8(pitm.payload) === 0
			? reader.u16(pitm.payload + 4)
			: reader.u32(pitm.payload + 4);
	const { flags, entries } = placeAssociations(reader, ipma);
	if ((entries.at(-1)?.end ?? 0) > ipma.end) return null;
	const primary = entries.find((entry) => entry.id === primaryId);
	if (!primary) return null;
	return {
		meta,
		iloc,
		iprp,
		ipco,
		ipma,
		properties,
		locations: placeLocations(reader, iloc),
		primary,
		wideIndex: (flags & 1) === 1,
		colour: colourOfEntry(reader, properties, primary),
	};
};

const colrProfileBox = (icc: Uint8Array) => {
	const box = new Uint8Array(12 + icc.length);
	new DataView(box.buffer).setUint32(0, box.length);
	box.set(new TextEncoder().encode("colrprof"), 4);
	box.set(icc, 12);
	return box;
};

const splice = (bytes: Uint8Array, insertions: Insertion[]) => {
	const grown = insertions.reduce((sum, { data }) => sum + data.length, 0);
	const out = new Uint8Array(bytes.length + grown);
	let from = 0;
	let to = 0;
	for (const { at, data } of insertions) {
		out.set(bytes.subarray(from, at), to);
		to += at - from;
		out.set(data, to);
		to += data.length;
		from = at;
	}
	out.set(bytes.subarray(from), to);
	return out;
};

const writeField = (
	view: DataView,
	at: number,
	size: number,
	value: number,
) => {
	if (size === 4 && value <= 0xffffffff) view.setUint32(at, value);
	else if (size === 8) {
		view.setUint32(at, Math.floor(value / 2 ** 32));
		view.setUint32(at + 4, value % 2 ** 32);
	} else return false;
	return true;
};

const relocate = (
	view: DataView,
	iloc: Box,
	locations: PlacedLocation[],
	moved: (position: number) => number,
) => {
	const rewrite = (field: Field, value: number, next: number) => {
		if (value === next) return true;
		if (field.at < iloc.payload || field.at + field.size > iloc.end)
			return false;
		return writeField(view, moved(field.at), field.size, next);
	};
	for (const { method, base, baseField, extents } of locations) {
		if (method !== 0) continue;
		for (const { offset, offsetField } of extents) {
			const ok =
				offsetField.size > 0
					? rewrite(offsetField, offset, moved(base + offset) - base)
					: rewrite(baseField, base, moved(base));
			if (!ok) return false;
		}
	}
	return true;
};

const withProfile = (
	bytes: Uint8Array,
	layout: Layout,
	icc: Uint8Array,
): Uint8Array | null => {
	const { meta, iloc, iprp, ipco, ipma, properties, primary, wideIndex } =
		layout;
	const index = properties.length + 1;
	if (index >= (wideIndex ? 0x8000 : 0x80)) return null;
	if (primary.associations.length >= MAX_ASSOCIATIONS) return null;
	if (primary.end > ipma.end) return null;
	const association = wideIndex
		? Uint8Array.of(index >> 8, index & 0xff)
		: Uint8Array.of(index);
	const insertions: Insertion[] = [
		{ at: ipco.end, data: colrProfileBox(icc) },
		{ at: primary.end, data: association },
	].sort((a, b) => a.at - b.at);
	const moved = (position: number) =>
		insertions.reduce(
			(shifted, { at, data }) =>
				at <= position ? shifted + data.length : shifted,
			position,
		);
	const out = splice(bytes, insertions);
	const view = new DataView(out.buffer);
	for (const box of [meta, iprp, ipco, ipma])
		view.setUint32(moved(box.start), moved(box.end) - moved(box.start));
	out[moved(primary.countAt)] = primary.associations.length + 1;
	return relocate(view, iloc, layout.locations, moved) ? out : null;
};

const parsed = <T>(read: () => T, fallback: T): T => {
	try {
		return read();
	} catch (error) {
		if (error instanceof TruncatedBox || error instanceof RangeError)
			return fallback;
		throw error;
	}
};

export const avifColourOf = (bytes: Uint8Array): AvifColour | null =>
	parsed(() => layoutOf(bytes)?.colour ?? null, null);

const lacksDisplayP3Profile = ({ nclx, icc }: AvifColour) =>
	!icc &&
	nclx?.primaries === DISPLAY_P3_PRIMARIES &&
	nclx.transfer === SRGB_TRANSFER;

export const withDisplayP3Profile = (bytes: Uint8Array): Uint8Array =>
	parsed(() => {
		const layout = layoutOf(bytes);
		if (!layout || !lacksDisplayP3Profile(layout.colour)) return bytes;
		return withProfile(bytes, layout, DISPLAY_P3_ICC) ?? bytes;
	}, bytes);
