const MASK = (1n << 64n) - 1n;
const P1 = 11400714785074694791n;
const P2 = 14029467366897019727n;
const P3 = 1609587929392839161n;
const P4 = 9650029242287828579n;
const P5 = 2870177450012600261n;

const wrap = (value: bigint) => value & MASK;
const rotl = (value: bigint, bits: bigint) =>
	wrap((value << bits) | (value >> (64n - bits)));
const round = (acc: bigint, lane: bigint) =>
	wrap(rotl(wrap(acc + wrap(lane * P2)), 31n) * P1);
const merge = (hash: bigint, lane: bigint) =>
	wrap((hash ^ round(0n, lane)) * P1 + P4);

const stripes = (view: DataView, end: number, seed: bigint) => {
	const lanes = [wrap(seed + P1 + P2), wrap(seed + P2), seed, wrap(seed - P1)];
	let offset = 0;
	for (; offset + 32 <= end; offset += 32)
		for (let lane = 0; lane < 4; lane += 1)
			lanes[lane] = round(
				lanes[lane]!,
				view.getBigUint64(offset + lane * 8, true),
			);
	const [a, b, c, d] = lanes as [bigint, bigint, bigint, bigint];
	const mixed = wrap(rotl(a, 1n) + rotl(b, 7n) + rotl(c, 12n) + rotl(d, 18n));
	return { hash: lanes.reduce(merge, mixed), offset };
};

const avalanche = (value: bigint) => {
	let hash = wrap((value ^ (value >> 33n)) * P2);
	hash = wrap((hash ^ (hash >> 29n)) * P3);
	return hash ^ (hash >> 32n);
};

export const xxh64 = (bytes: Uint8Array, seed = 0n) => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const length = bytes.byteLength;
	let { hash, offset } =
		length >= 32
			? stripes(view, length, seed)
			: { hash: wrap(seed + P5), offset: 0 };
	hash = wrap(hash + BigInt(length));
	for (; offset + 8 <= length; offset += 8)
		hash = wrap(
			rotl(hash ^ round(0n, view.getBigUint64(offset, true)), 27n) * P1 + P4,
		);
	if (offset + 4 <= length) {
		hash = wrap(
			rotl(hash ^ wrap(BigInt(view.getUint32(offset, true)) * P1), 23n) * P2 +
				P3,
		);
		offset += 4;
	}
	for (; offset < length; offset += 1)
		hash = wrap(rotl(hash ^ wrap(BigInt(bytes[offset]!) * P5), 11n) * P1);
	return avalanche(hash);
};

export const contentDigest = (text: string) =>
	xxh64(new TextEncoder().encode(text)).toString(16).padStart(16, "0");
