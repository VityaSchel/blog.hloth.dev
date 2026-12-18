import { afterAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { canGenerateFixtures } from "../hdr/ready";
import { generateFixtures } from "./generate";
import { renderIntents } from "./intents";
import { withMpf } from "./mpf";

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-fixtures-"));
afterAll(() => rm(workspace, { recursive: true, force: true }));

const digest = async (file: string) =>
	createHash("sha256")
		.update(await Bun.file(file).bytes())
		.digest("hex");

describe("fixture generation", () => {
	test("raw intents are deterministic", () => {
		const first = renderIntents(64, 48);
		const second = renderIntents(64, 48);
		expect(Buffer.compare(first.sdr, second.sdr)).toBe(0);
		expect(Buffer.compare(first.hdr, second.hdr)).toBe(0);
		expect(first.hdr.length).toBe(64 * 48 * 4);
	});

	test("the MPF writer points the second image at its real offset", () => {
		const primary = Uint8Array.from([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
		const secondary = Uint8Array.from([0xff, 0xd8, 9, 0xff, 0xd9]);
		const joined = withMpf(primary, secondary);
		const view = new DataView(joined.buffer);
		const entries = 10 + 50;
		const offset = view.getUint32(entries + 16 + 8);
		expect(joined.length).toBe(primary.length + 90 + secondary.length);
		expect(joined.subarray(10 + offset)).toEqual(secondary);
	});

	test.skipIf(!canGenerateFixtures())(
		"produces byte-identical fixtures on every run",
		async () => {
			const first = await generateFixtures(path.join(workspace, "a"), 320, 240);
			const second = await generateFixtures(
				path.join(workspace, "b"),
				320,
				240,
			);
			for (const key of Object.keys(first) as (keyof typeof first)[])
				expect({ key, hash: await digest(second[key]) }).toEqual({
					key,
					hash: await digest(first[key]),
				});
		},
		60_000,
	);
});
