const encoder = new TextEncoder();

export const concat = (...parts: Uint8Array[]): Uint8Array => {
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		out.set(part, offset);
		offset += part.length;
	}
	return out;
};

export const uint = (value: number, size: number): Uint8Array => {
	const out = new Uint8Array(size);
	for (let index = size - 1, rest = value; index >= 0; index--) {
		out[index] = rest & 0xff;
		rest = Math.floor(rest / 256);
	}
	return out;
};

export const u8 = (value: number) => uint(value, 1);
export const u16 = (value: number) => uint(value, 2);
export const u32 = (value: number) => uint(value, 4);
export const i32 = (value: number) => uint(value >>> 0, 4);
export const fourcc = (value: string) => encoder.encode(value.padEnd(4, " "));

export const box = (type: string, ...payload: Uint8Array[]): Uint8Array => {
	const body = concat(...payload);
	return concat(u32(body.length + 8), fourcc(type), body);
};

export const fullBox = (
	type: string,
	version: number,
	flags: number,
	...payload: Uint8Array[]
) => box(type, u8(version), uint(flags, 3), ...payload);

export const ftyp = (major: string, ...compatible: string[]) =>
	box("ftyp", fourcc(major), u32(0), ...compatible.map(fourcc));

export const infe = (id: number, type: string, flags = 0) =>
	fullBox("infe", 2, flags, u16(id), u16(0), fourcc(type), u8(0));

export const iinf = (...entries: Uint8Array[]) =>
	fullBox("iinf", 0, 0, u16(entries.length), ...entries);

export const iref = (from: number, ...to: number[]) =>
	fullBox("iref", 0, 0, box("dimg", u16(from), u16(to.length), ...to.map(u16)));

export const altr = (group: number, ...entities: number[]) =>
	fullBox("altr", 0, 0, u32(group), u32(entities.length), ...entities.map(u32));

export const grpl = (...groups: Uint8Array[]) => box("grpl", ...groups);

export const pitm = (id: number) => fullBox("pitm", 0, 0, u16(id));

const hdlr = () =>
	fullBox("hdlr", 0, 0, u32(0), fourcc("pict"), new Uint8Array(13));

export const meta = (...children: Uint8Array[]) =>
	fullBox("meta", 0, 0, hdlr(), ...children);

export const mdat = (size: number) => box("mdat", new Uint8Array(size));
