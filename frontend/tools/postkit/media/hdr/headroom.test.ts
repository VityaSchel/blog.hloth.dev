import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gainMapAvif, sdrAvif } from "../../hdr/fixture";
import { plan } from "../plan";
import type { Probe } from "../probe";
import { reportedHeadroom } from "./headroom";

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-headroom-"));

afterAll(() => rm(workspace, { recursive: true, force: true }));

const SOURCE_HEADROOM = 6.9058723;
const ENCODED_STOPS = 1.49;

const source: Probe = {
	path: "/tmp/20250706_162238.jpeg",
	kind: "still",
	subsampled: true,
	hdr: { width: 4284, height: 5712, headroom: SOURCE_HEADROOM },
};

const written = async (name: string, bytes: Uint8Array) => {
	const file = path.join(workspace, name);
	await Bun.write(file, bytes);
	return file;
};

describe("reported HDR headroom", () => {
	test("comes from the encoded AVIF, not from the source's declared headroom", async () => {
		const hdrPlan = plan(source, workspace, "abc.avif");
		expect(hdrPlan.kind).toBe("hdr");
		const encoded = await written(
			"encoded.avif",
			await gainMapAvif(96, 64, [ENCODED_STOPS * 100, 100]),
		);
		const headroom = await reportedHeadroom(hdrPlan, [encoded]);
		expect(headroom).toBeCloseTo(2 ** ENCODED_STOPS, 5);
		expect(Math.log2(headroom!)).toBeCloseTo(ENCODED_STOPS, 5);
		expect(headroom).not.toBeCloseTo(SOURCE_HEADROOM, 1);
	});

	test("an HDR plan whose output lost its gain map reports no headroom", async () => {
		const hdrPlan = plan(source, workspace, "abc.avif");
		const flat = await written("flat.avif", await sdrAvif());
		expect(await reportedHeadroom(hdrPlan, [flat])).toBeUndefined();
	});

	test("still plans never report headroom", async () => {
		const still = plan({ ...source, hdr: undefined }, workspace, "abc.avif");
		const encoded = await written("still.avif", await gainMapAvif());
		expect(await reportedHeadroom(still, [encoded])).toBeUndefined();
	});
});
