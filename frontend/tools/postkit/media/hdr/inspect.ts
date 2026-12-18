import sharp from "sharp";
import { inspectAvifFile } from "$lib/hdr/gain-map";
import { scanItems } from "$lib/hdr/item-sizes";
import { run } from "../toolchain";
import { probeHdr } from "./pair";
import { alternateHeadroomOf } from "./gain-map";

export type HdrFacts = {
	file: string;
	bytes: number;
	width: number;
	height: number;
	imageIoHeadroom: number;
	alternateHeadroom: number | null;
	detected: boolean;
	transformedItems: number[];
	gainMapBytes: number | null;
	baseBytes: number | null;
	itemTypes: string[];
	metadataTags: string[];
	brightest: { x: number; y: number };
};

const PRIVATE_GROUPS =
	/^(IFD\d|ExifIFD|SubIFD|GPS|InteropIFD|MakerNotes|Apple|XMP)/;

const metadataTags = async (file: string) => {
	const { stdout } = await run(["exiftool", "-j", "-G1", "-a", file]);
	const record = (JSON.parse(stdout || "[{}]")[0] ?? {}) as object;
	return Object.keys(record).filter((key) => PRIVATE_GROUPS.test(key));
};

const brightestPoint = async (file: string) => {
	const { data, info } = await sharp(file)
		.greyscale()
		.raw()
		.toBuffer({ resolveWithObject: true });
	let [peak, sumX, sumY, count] = [0, 0, 0, 0];
	for (const value of data) peak = Math.max(peak, value);
	for (let index = 0; index < data.length; index++) {
		if (data[index] < peak - 4) continue;
		sumX += index % info.width;
		sumY += Math.floor(index / info.width);
		count++;
	}
	return { x: sumX / count / info.width, y: sumY / count / info.height };
};

export const inspectHdr = async (file: string): Promise<HdrFacts> => {
	const bytes = await Bun.file(file).bytes();
	const inspection = await inspectAvifFile(file);
	const scan = scanItems(bytes);
	const sizeOf = (item: number | null) =>
		item === null ? null : (scan.sizes.get(item) ?? null);
	const report = await probeHdr(file);
	return {
		file,
		bytes: bytes.length,
		width: report?.width ?? 0,
		height: report?.height ?? 0,
		imageIoHeadroom: report?.headroom ?? 0,
		alternateHeadroom: await alternateHeadroomOf(file),
		detected: inspection.gainMap,
		transformedItems: inspection.transformedItems,
		gainMapBytes: sizeOf(inspection.gainMapItem),
		baseBytes: sizeOf(inspection.primaryItem),
		itemTypes: [...new Set(scan.itemTypes.values())].sort(),
		metadataTags: await metadataTags(file),
		brightest: await brightestPoint(file),
	};
};

if (import.meta.main)
	console.log(
		JSON.stringify(await Promise.all(Bun.argv.slice(2).map(inspectHdr))),
	);
