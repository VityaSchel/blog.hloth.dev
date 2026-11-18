import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { sweepStaging } from "../../../src/editor/server/staging-sweep";

const root = mkdtempSync(path.join(tmpdir(), "postkit-sweep-test-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const folder = (name: string, ageHours: number) => {
	const directory = path.join(root, name);
	mkdirSync(path.join(directory, "scratch"), { recursive: true });
	const time = (Date.now() - ageHours * 3_600_000) / 1000;
	utimesSync(directory, time, time);
	return directory;
};

test("stale upload and encode staging folders are removed, fresh and foreign ones kept", async () => {
	const upload = folder("postkit-03ADs3", 30);
	const encode = folder("postkit-encode-9gX4Si", 7);
	const fresh = folder("postkit-encode-AbC123", 1);
	folder("postkit-trash", 48);
	folder("postkit-e2e-exitfix4", 48);
	folder("other-9gX4Si", 48);
	const swept = await sweepStaging(root);
	expect(swept.sort()).toEqual([encode, upload].sort());
	const { readdirSync } = await import("node:fs");
	expect(readdirSync(root).sort()).toEqual(
		[
			path.basename(fresh),
			"postkit-trash",
			"postkit-e2e-exitfix4",
			"other-9gX4Si",
		].sort(),
	);
});
