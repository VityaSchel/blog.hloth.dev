import {
	altr,
	box,
	concat,
	ftyp,
	fullBox,
	grpl,
	iinf,
	infe,
	iref,
	meta,
	pitm,
	u32,
} from "./boxes";
import { toneMapPayload } from "./inject";
import type { Location } from "$lib/hdr/item-boxes";
import { writeAssociations, writeLocations } from "./meta-parts";

export type Transform = "irot" | "imir" | "clap" | "pasp";

type GainMapLayout = {
	brands: string[];
	group: number[];
	dimg: number[];
	transforms: Partial<Record<number, Transform>>;
	alternate: [number, number];
	payloadGap?: number;
};

const validLayout = (): GainMapLayout => ({
	brands: ["avif", "mif1", "miaf", "tmap"],
	group: [3, 1],
	dimg: [1, 2],
	transforms: {},
	alternate: [3, 2],
});

const PROPERTIES = ["ispe", "irot", "imir", "clap", "pasp"] as const;

const property = (type: (typeof PROPERTIES)[number]) =>
	type === "ispe"
		? fullBox("ispe", 0, 0, u32(64), u32(64))
		: type === "irot" || type === "imir"
			? box(type, new Uint8Array(1))
			: box(type, new Uint8Array(type === "clap" ? 32 : 8));

const properties = (layout: GainMapLayout) =>
	box(
		"iprp",
		box("ipco", ...PROPERTIES.map(property)),
		writeAssociations({
			version: 0,
			flags: 0,
			entries: [1, 2, 3].map((id) => {
				const transform = layout.transforms[id];
				return {
					id,
					associations: [
						{ essential: false, index: 1 },
						...(transform
							? [{ essential: true, index: PROPERTIES.indexOf(transform) + 1 }]
							: []),
					],
				};
			}),
		}),
	);

const buildMeta = (layout: GainMapLayout, payload: Uint8Array, shift = 0) => {
	const inMdat = layout.payloadGap !== undefined;
	const locations: Location[] = [
		{ id: 1, method: 0, base: 0, extents: [{ offset: 0, length: 16 }] },
		{ id: 2, method: 0, base: 0, extents: [{ offset: 16, length: 16 }] },
		{
			id: 3,
			method: inMdat ? 0 : 1,
			base: 0,
			extents: [
				{
					offset: inMdat ? 32 + layout.payloadGap! : 0,
					length: payload.length,
				},
			],
		},
	];
	return meta(
		pitm(1),
		writeLocations(locations, shift),
		iinf(infe(1, "av01"), infe(2, "av01", 1), infe(3, "tmap")),
		properties(layout),
		iref(3, ...layout.dimg),
		grpl(altr(4, ...layout.group)),
		...(inMdat ? [] : [box("idat", payload)]),
	);
};

export const gainMapFile = (overrides: Partial<GainMapLayout> = {}) => {
	const layout = { ...validLayout(), ...overrides };
	const payload = toneMapPayload(layout.alternate);
	const [major = "avif", ...compatible] = layout.brands;
	const header = ftyp(major, ...compatible);
	const draft = buildMeta(layout, payload);
	const mdatStart = header.length + draft.length + 8;
	const tail =
		layout.payloadGap === undefined
			? new Uint8Array(32)
			: concat(new Uint8Array(32 + layout.payloadGap), payload);
	return concat(
		header,
		buildMeta(layout, payload, mdatStart),
		box("mdat", tail),
	);
};
