import { BoxReader } from "$lib/hdr/isobmff";
import { concat } from "./bytes";
import { box, groupMembers, metaBox } from "./heif-boxes";
import { auxiliaryOf, readMeta, targetsOf, type HeifMeta } from "./heif-items";
import { dataOf, gainMapNotes } from "./heif-notes";
import { OriginalRefused } from "./refused";

const PICTURES = new Set(["hvc1", "av01", "grid", "iovl", "iden", "tmap"]);
const PROPERTIES = new Set(
	"ispe pixi colr hvcC av1C irot imir clap pasp auxC clli mdcv cclv amve a1op a1lx lsel".split(
		" ",
	),
);
const AUXILIARY =
	/^(urn:com:apple:photo:2020:aux:hdrgainmap|urn:mpeg:hevc:2015:auxid:1|urn:mpeg:mpegB:cicp:systems:auxiliary:alpha)\0/;
const MAX_ID = 0xffff;

const pictureIds = (meta: HeifMeta) => {
	const types = new Map(meta.items.map(({ id, type }) => [id, type]));
	const kept = new Set<number>();
	const keep = (id: number) => {
		if (kept.has(id)) return;
		const type = types.get(id) ?? "unknown";
		if (!PICTURES.has(type))
			throw new OriginalRefused(
				`This file's picture is a ${type} item that Postkit doesn't know.`,
			);
		kept.add(id);
		targetsOf(meta, "dimg", id).forEach(keep);
	};
	keep(meta.primary);
	for (const { id, type } of meta.items)
		if (type === "tmap" && targetsOf(meta, "dimg", id).includes(meta.primary))
			keep(id);
	for (const { id } of meta.items)
		if (
			AUXILIARY.test(auxiliaryOf(meta, id)) &&
			targetsOf(meta, "auxl", id).some((target) => kept.has(target))
		)
			keep(id);
	return kept;
};

export const stripHeif = (bytes: Uint8Array) => {
	const reader = new BoxReader(bytes);
	const top = reader.children(0, bytes.length);
	const [ftyp, meta] = ["ftyp", "meta"].map((type) =>
		top.find((entry) => entry.type === type),
	);
	if (!ftyp || !meta || top.some(({ type }) => type === "moov"))
		throw new OriginalRefused("This file isn't a single HEIF picture.");
	const source = readMeta(reader, reader.complete(meta));
	const pictures = pictureIds(source);
	const described = gainMapNotes(reader, source, pictures);
	const kept = new Set([...pictures, ...described.map(({ item }) => item.id)]);
	if ([...kept].some((id) => id > MAX_ID))
		throw new OriginalRefused("This file numbers its parts too high.");
	const placed = [
		...source.items
			.filter(({ id }) => pictures.has(id))
			.map(({ id }) => dataOf(reader, source, id)),
		...described.map((entry) => entry.placed),
	];
	const used = new Set(
		source.associations.entries
			.filter(({ id }) => kept.has(id))
			.flatMap(({ associations }) => associations.map(({ index }) => index)),
	);
	const parts = {
		items: [
			...source.items
				.filter(({ id }) => pictures.has(id))
				.map((item) => ({ ...item, contentType: "" })),
			...described.map(({ item }) => item),
		],
		references: source.references
			.filter(({ type }) => ["dimg", "auxl", "cdsc", "prem"].includes(type))
			.filter(({ from }) => kept.has(from))
			.map((entry) => ({
				...entry,
				to: entry.to.filter((target) => kept.has(target)),
			}))
			.filter(({ to }) => to.length),
		properties: [...used]
			.filter((index) =>
				PROPERTIES.has(source.properties[index - 1]?.type ?? ""),
			)
			.sort((a, b) => a - b),
		groups: source.groups.filter((group) =>
			groupMembers(group).every((id) => kept.has(id)),
		),
		placed,
	};
	const head = bytes.subarray(ftyp.start, ftyp.end);
	const mdatAt = head.length + metaBox(source, parts, 0).length + 8;
	const pixels = placed.filter(({ method }) => method === 0);
	return concat(
		head,
		metaBox(source, parts, mdatAt),
		box("mdat", ...pixels.map(({ data }) => data)),
	);
};
