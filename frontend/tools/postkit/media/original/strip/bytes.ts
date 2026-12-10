export const ascii = (bytes: Uint8Array, start = 0, end = bytes.length) =>
	Buffer.from(bytes.subarray(start, end)).toString("latin1");

export const text = (value: string) => new Uint8Array(Buffer.from(value));

export const startsWith = (bytes: Uint8Array, prefix: string) =>
	ascii(bytes, 0, prefix.length) === prefix;

export const concat = (...parts: Uint8Array[]) =>
	new Uint8Array(Buffer.concat(parts));

export const viewOf = (bytes: Uint8Array) =>
	new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

export const u16 = (...values: number[]) => {
	const bytes = new Uint8Array(values.length * 2);
	values.forEach((value, index) => viewOf(bytes).setUint16(index * 2, value));
	return bytes;
};

export const u32 = (...values: number[]) => {
	const bytes = new Uint8Array(values.length * 4);
	values.forEach((value, index) => viewOf(bytes).setUint32(index * 4, value));
	return bytes;
};
