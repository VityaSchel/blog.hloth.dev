import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	buildTaggedOriginals,
	type TaggedOriginals,
} from "../fixtures/tagged-originals";
import { locate } from "../toolchain";
import { OriginalRefused, shipOriginal } from "./index";
import { residueOf } from "./residue";

const TOOLS = ["exiftool", "swiftc", "ultrahdr_app", "avifenc", "sips"];
const ready = TOOLS.every((tool) => locate(tool) !== null);

let root = "";
let files: TaggedOriginals;

beforeAll(async () => {
	if (!ready) return;
	root = await mkdtemp(path.join(tmpdir(), "postkit-original-"));
	files = await buildTaggedOriginals(path.join(root, "sources"));
}, 120_000);

afterAll(() => (root ? rm(root, { recursive: true, force: true }) : undefined));

const read = async (file: string) => Buffer.from(await Bun.file(file).bytes());

const PLANTED = ["Private", "PK-SERIAL", "PK-LENS", "Postkit Test Camera"];

const planted = async (file: string) => {
	const bytes = await read(file);
	return PLANTED.filter((secret) => bytes.includes(secret));
};

const ship = async (name: keyof TaggedOriginals) => {
	const source = files[name];
	const before = await read(source);
	const result = await shipOriginal(source, path.join(root, "post"), name);
	expect(
		before.equals(await read(source)),
		"the stored original is never touched",
	).toBe(true);
	return { result, target: path.join(root, "post", result.file) };
};

const FORMATS = [
	"jpeg",
	"png",
	"heic",
	"webp",
	"avif",
	"tiff",
	"gif",
	"ultraHdr",
	"appleHeic",
] as const;

describe.skipIf(!ready)("shipOriginal", () => {
	test.each(FORMATS)(
		"a %s copy keeps its pixels and nothing else",
		async (name) => {
			const { result, target } = await ship(name);
			const { before, after } = result.proof;
			expect(result.file).toBe(
				`${name}-original${path.extname(files[name]).toLowerCase()}`,
			);
			expect(await planted(files[name]), "the fixture is tagged").not.toEqual(
				[],
			);
			expect(await planted(target), "no planted text in the bytes").toEqual([]);
			expect(await residueOf(target), "exiftool agrees").toEqual([]);
			expect(after).toEqual(before);
		},
		60_000,
	);

	test("a turned JPEG stays turned and loses even its capture settings", async () => {
		const { result, target } = await ship("jpeg");
		expect(await residueOf(files.jpeg)).toEqual(
			expect.arrayContaining([
				"ExifIFD:FNumber",
				"ExifIFD:ISO",
				"File:Comment",
			]),
		);
		expect(result.proof.after.orientation).toBe(6);
		expect(result.facts).toMatchObject({
			format: "JPEG",
			width: 240,
			height: 320,
			downloads: false,
		});
		expect(await residueOf(target)).toEqual([]);
	});

	test("gain maps keep their headroom in JPEG and HEIC", async () => {
		const ultra = (await ship("ultraHdr")).result.proof.after;
		expect(ultra.isoGainMap).toBeTruthy();
		expect(ultra.streams).toHaveLength(2);
		expect(ultra.hdr?.headroom).toBeGreaterThan(1);
		const { result } = await ship("appleHeic");
		expect(result.proof.after.appleGainMap).toBeTruthy();
		expect(result.proof.after.hdr?.headroom).toBeGreaterThan(1);
		expect(result.facts).toMatchObject({ format: "HEIC", downloads: true });
	});

	test("shipping the same upload again leaves the landed file alone", async () => {
		const { target } = await ship("webp");
		const before = (await stat(target)).ino;
		await ship("webp");
		expect((await stat(target)).ino).toBe(before);
	});

	test.each([
		["drawing.bmp", "BM", /can't ship \.bmp/],
		["raw.dng", "II*\0", /needs its camera tags/],
		["broken.jpg", "not a jpeg at all, really", /isn't a picture file/],
		[
			"cut.jpg",
			"\xff\xd8\xff\xe0\0\x10JFIF\0\x01\x01\0\0\x01\0\x01\0\0\xff\xdb",
			/damaged|can't be read/,
		],
	])("%s is refused and nothing lands", async (name, body, reason) => {
		const source = path.join(root, "sources", name);
		await Bun.write(source, Buffer.from(body, "latin1"));
		const post = path.join(root, "refused");
		const shipping = shipOriginal(source, post, "refused");
		await expect(shipping).rejects.toBeInstanceOf(OriginalRefused);
		await expect(shipping).rejects.toThrow(reason);
		expect(await readdir(post).catch(() => [])).toEqual([]);
	});
});
