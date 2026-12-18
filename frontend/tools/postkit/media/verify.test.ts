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
