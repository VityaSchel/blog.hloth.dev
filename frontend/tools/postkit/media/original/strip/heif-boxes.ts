import { concat, text, u16, u32, viewOf } from "./bytes";
import type { HeifMeta, Item, Reference } from "./heif-items";

export type Placed = { id: number; method: number; data: Uint8Array };

export const box = (type: string, ...parts: Uint8Array[]) => {
	const body = concat(...parts);
	return concat(u32(body.length + 8), text(type), body);
};

const NO_FLAGS = u32(0);
const HANDLER = concat(u32(0), text("pict"), u32(0, 0, 0), new Uint8Array(1));

const infe = ({ id, type, hidden, contentType }: Item) =>
	box(
		"infe",
		u32(0x02000000 | Number(hidden)),
		u16(id, 0),
		text(type),
		new Uint8Array(1),
		...(contentType ? [text(`${contentType}\0`)] : []),
	);

const reference = ({ type, from, to }: Reference) =>
	box(type, u16(from, to.length, ...to));

const associationsOf = (meta: HeifMeta, kept: Set<number>, used: number[]) => {
	const entries = meta.associations.entries.filter(({ id }) => kept.has(id));
	return box(
		"ipma",
		u32(1),
		u32(entries.length),
		...entries.map(({ id, associations }) => {
			const mapped = associations.filter(({ index }) => used.includes(index));
			return concat(
				u16(id),
				new Uint8Array([mapped.length]),
				u16(
					...mapped.map(
						({ essential, index }) =>
							(essential ? 0x8000 : 0) | (used.indexOf(index) + 1),
					),
				),
			);
		}),
	);
};

const locationsOf = (placed: Placed[], mdatAt: number) => {
	const ends = [mdatAt, 0];
	return box(
		"iloc",
		u32(0x01000000),
		new Uint8Array([0x44, 0x00]),
		u16(placed.length),
		...placed.map(({ id, method, data }) => {
			const at = ends[method];
			ends[method] += data.length;
			return concat(u16(id, method, 0, 1), u32(at, data.length));
		}),
	);
};

export const metaBox = (
	meta: HeifMeta,
	kept: {
		items: Item[];
		references: Reference[];
		properties: number[];
		groups: Uint8Array[];
		placed: Placed[];
	},
	mdatAt: number,
) => {
	const ids = new Set(kept.items.map(({ id }) => id));
	const inline = kept.placed.filter(({ method }) => method === 1);
	return box(
		"meta",
		NO_FLAGS,
		box("hdlr", NO_FLAGS, HANDLER),
		box("pitm", NO_FLAGS, u16(meta.primary)),
		locationsOf(kept.placed, mdatAt),
		box("iinf", NO_FLAGS, u16(kept.items.length), ...kept.items.map(infe)),
		...(kept.references.length
			? [box("iref", NO_FLAGS, ...kept.references.map(reference))]
			: []),
		box(
			"iprp",
			box(
				"ipco",
				...kept.properties.map((index) => meta.properties[index - 1].bytes),
			),
			associationsOf(meta, ids, kept.properties),
		),
		...(inline.length ? [box("idat", ...inline.map(({ data }) => data))] : []),
		...(kept.groups.length ? [box("grpl", ...kept.groups)] : []),
	);
};

export const groupMembers = (group: Uint8Array) => {
	const view = viewOf(group);
	return Array.from({ length: view.getUint32(16) }, (_, index) =>
		view.getUint32(20 + index * 4),
	);
};
