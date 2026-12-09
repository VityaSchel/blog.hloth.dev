import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
	buildTaggedOriginals,
	type TaggedOriginals,
} from "../fixtures/tagged-originals";
import { locate, run } from "../toolchain";
import { verify } from "../verify";
import { OriginalRefused, ORIGINAL_RULES, shipOriginal } from "./index";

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

const sha256 = async (file: string) =>
	createHash("sha256")
		.update(await Bun.file(file).bytes())
		.digest("hex");

const tags = async (file: string) => {
	const { stdout } = await run([
		"exiftool",
		"-j",
		"-ee",
		"-G1",
		"-a",
		"-u",
		file,
	]);
	return JSON.parse(stdout)[0] as Record<string, unknown>;
};

const PERSONAL =
	/GPS|SerialNumber|OwnerName|Artist|Copyright|Make|Model|DateTimeOriginal|Creator|City|Location|Author|Comment|Software/;

const personal = (kept: Record<string, unknown>) =>
	Object.keys(kept).filter(
		(key) => PERSONAL.test(key) && !/^ICC[-_]/.test(key),
	);

const ship = async (name: keyof TaggedOriginals) => {
	const source = files[name];
	const before = await sha256(source);
	const result = await shipOriginal(source, path.join(root, "post"), name);
	expect(await sha256(source), "the stored original is never touched").toBe(
		before,
	);
	const target = path.join(root, "post", result.file);
	return { result, target, kept: await tags(target) };
};

describe.skipIf(!ready)("shipOriginal", () => {
	test.each(["jpeg", "png", "heic", "webp", "avif"] as const)(
		"a %s copy drops location and identity and keeps its pixels",
		async (name) => {
			const { result, target, kept } = await ship(name);
			expect(result.file).toBe(
				`${name}-original${path.extname(files[name]).toLowerCase()}`,
			);
			expect(personal(kept)).toEqual([]);
			expect((await verify(target, ORIGINAL_RULES)).findings).toEqual([]);
			expect(result.proof.after.image.pixels).toBe(
				result.proof.before.image.pixels,
			);
			if (result.proof.before.sharp)
				expect(
					createHash("sha256")
						.update(await sharp(target).raw().toBuffer())
						.digest("hex"),
				).toBe(result.proof.before.sharp);
		},
		60_000,
	);

	test("a JPEG keeps orientation, the ICC profile and capture settings", async () => {
		const { kept, result } = await ship("jpeg");
		expect(kept).toMatchObject({
			"IFD0:Orientation": "Rotate 90 CW",
			"ExifIFD:FNumber": 1.8,
			"ExifIFD:ISO": 250,
			"ICC_Profile:ProfileDescription": "Display P3",
		});
		expect(result.facts).toMatchObject({
			format: "JPEG",
			width: 240,
			height: 320,
			downloads: false,
		});
	});

	test("an Ultra HDR JPEG keeps its gain map byte for byte", async () => {
		const { result } = await ship("ultraHdr");
		const { before, after } = result.proof;
		expect(after.isoGainMap).toEqual(before.isoGainMap!);
		expect(after.streams).toEqual(before.streams);
		expect(after.streams.length).toBeGreaterThan(0);
		expect(after.hdr?.headroom).toBeGreaterThan(1);
		expect(after.hdr).toEqual(before.hdr!);
	});

	test("an Apple HEIC keeps its HDR gain map and headroom", async () => {
		const { result, kept } = await ship("appleHeic");
		const { before, after } = result.proof;
		expect(after.appleGainMap).toEqual(before.appleGainMap!);
		expect(after.hdr?.headroom).toBeGreaterThan(1);
		expect(after.hdr).toEqual(before.hdr!);
		expect(result.facts).toMatchObject({ format: "HEIC", downloads: true });
		expect(Object.keys(kept).filter((key) => /GPS/.test(key))).toEqual([]);
	});

	test("shipping the same upload again leaves the landed file alone", async () => {
		const { target } = await ship("webp");
		const before = (await stat(target)).ino;
		await ship("webp");
		expect((await stat(target)).ino).toBe(before);
	});

	test("an unsupported format is refused and nothing lands", async () => {
		const bitmap = path.join(root, "sources", "drawing.bmp");
		await Bun.write(bitmap, "BM");
		const post = path.join(root, "refused");
		expect(shipOriginal(bitmap, post, "drawing")).rejects.toBeInstanceOf(
			OriginalRefused,
		);
		expect(await readdir(post).catch(() => [])).toEqual([]);
	});

	test("a file macOS can't decode is refused", async () => {
		const broken = path.join(root, "sources", "broken.jpg");
		await Bun.write(broken, "not a jpeg");
		const post = path.join(root, "refused");
		expect(shipOriginal(broken, post, "broken")).rejects.toThrow(
			/can't decode this JPEG/,
		);
		expect(await readdir(post).catch(() => [])).toEqual([]);
	});
});
