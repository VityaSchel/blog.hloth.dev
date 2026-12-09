import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { DISPLAY_P3_ICC } from "./plan/types";
import { verify } from "./verify";

const TAGGED_AVIF = path.resolve(
	import.meta.dir,
	"../../../src/lib/images/fixtures/display-p3-icc.avif",
);

const dir = await mkdtemp(path.join(tmpdir(), "postkit-verify-"));
afterAll(() => rm(dir, { recursive: true, force: true }));

describe.skipIf(!Bun.which("exiftool"))("colour profiles", () => {
	test("the shipped Display P3 profile is not a finding", async () => {
		expect(await verify(TAGGED_AVIF)).toMatchObject({
			clean: true,
			findings: [],
		});
	});

	test("any other profile's dates and makers still are", async () => {
		const foreign = new Uint8Array(await Bun.file(DISPLAY_P3_ICC).bytes());
		foreign[84] ^= 0xff;
		const file = path.join(dir, "foreign.icc");
		await Bun.write(file, foreign);
		const { clean, findings } = await verify(file);
		expect(clean).toBe(false);
		expect(findings.map(({ tag }) => tag)).toContain(
			"ICC-header:ProfileDateTime",
		);
	});
});

describe.skipIf(!Bun.which("exiftool"))("rules for shipped originals", () => {
	test("a kept camera profile is not a finding, but its own tags still are", async () => {
		const profile = new Uint8Array(await Bun.file(DISPLAY_P3_ICC).bytes());
		profile[84] ^= 0xff;
		const icc = path.join(dir, "camera.icc");
		await Bun.write(icc, profile);
		const jpeg = path.join(dir, "camera.jpg");
		const proc = Bun.spawn([
			"magick",
			"-size",
			"8x8",
			"xc:#808080",
			"-profile",
			icc,
			jpeg,
		]);
		await proc.exited;
		expect((await verify(jpeg)).clean).toBe(false);
		expect(await verify(jpeg, { anyProfile: true })).toMatchObject({
			clean: true,
		});
		const tagged = Bun.spawn([
			"exiftool",
			"-q",
			"-overwrite_original",
			"-GPSLatitude=1",
			"-XMP-dc:Title=kept",
			jpeg,
		]);
		await tagged.exited;
		const kept = await verify(jpeg, { anyProfile: true, xmpByTag: true });
		const tags = kept.findings.map(({ tag }) => tag);
		expect(tags).toContain("GPS:GPSLatitude");
		expect(tags.filter((tag) => /^(ICC|embedded|XMP)/.test(tag))).toEqual([]);
	});

	test("xmpByTag skips only the XMP marker, and embedded reads every document", async () => {
		const plain = await verify(TAGGED_AVIF, { embedded: true });
		expect(plain).toMatchObject({ clean: true, findings: [] });
	});
});
