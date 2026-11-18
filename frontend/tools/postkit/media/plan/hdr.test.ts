import { describe, expect, test } from "bun:test";
import { HDR_PAIR } from "../hdr/pair";
import { variantFileName } from "../naming";
import type { Probe } from "../probe";
import { snippetFor } from "../snippet";
import {
	headroomStops,
	plan,
	variantWidths,
	type HdrPlan,
	type ToolCapabilities,
} from "../plan";

const hdrSource = (width: number, height = 1200, headroom = 4.93): Probe => ({
	path: "/tmp/in.jpg",
	kind: "still",
	subsampled: true,
	hdr: { width, height, headroom },
});

const hdrPlanOf = (probe: Probe, capabilities?: ToolCapabilities) => {
	const result = plan(probe, "/out", "abc.avif", undefined, capabilities);
	if (result.kind !== "hdr")
		throw new Error(`expected hdr, got ${result.kind}`);
	return result;
};

const flag = (command: string[], name: string) =>
	command[command.indexOf(name) + 1];

const byTool = (result: HdrPlan, tool: string) =>
	result.jobs.flat().filter((command) => command[0] === tool);

describe("HDR variant widths", () => {
	test("add 680 and 1360 below the original and keep the original", () => {
		expect(variantWidths(1600)).toEqual([680, 1360, null]);
		expect(variantWidths(4032)).toEqual([680, 1360, null]);
	});

	test("skip widths at or above the oriented original", () => {
		expect(variantWidths(1360)).toEqual([680, null]);
		expect(variantWidths(1000)).toEqual([680, null]);
		expect(variantWidths(680)).toEqual([null]);
		expect(variantWidths(320)).toEqual([null]);
	});
});

describe("variant naming", () => {
	test("appends the width before the extension", () => {
		expect(variantFileName("abc.avif", 680)).toBe("abc-680w.avif");
		expect(variantFileName("abc.avif", null)).toBe("abc.avif");
	});
});

describe("HDR plans", () => {
	test("sources with headroom take the HDR path, others stay still", () => {
		expect(hdrPlanOf(hdrSource(1600)).kind).toBe("hdr");
		const still = { ...hdrSource(1600), hdr: undefined };
		expect(plan(still, "/out", "abc.avif").kind).toBe("still");
	});

	test("list the original first, then the width variants", () => {
		expect(hdrPlanOf(hdrSource(1600)).outputs).toEqual([
			"/out/abc.avif",
			"/out/abc-680w.avif",
			"/out/abc-1360w.avif",
		]);
		expect(hdrPlanOf(hdrSource(1200, 1600)).outputs).toEqual([
			"/out/abc.avif",
			"/out/abc-680w.avif",
		]);
	});

	test("pair each width from the source into the scratch directory", () => {
		const pairs = byTool(hdrPlanOf(hdrSource(1600)), HDR_PAIR);
		expect(pairs.map((command) => command.slice(1))).toEqual([
			[
				"pair",
				"/tmp/in.jpg",
				"/out/scratch/abc-680w-base.png",
				"/out/scratch/abc-680w-alternate.png",
				"680",
			],
			[
				"pair",
				"/tmp/in.jpg",
				"/out/scratch/abc-1360w-base.png",
				"/out/scratch/abc-1360w-alternate.png",
				"1360",
			],
			[
				"pair",
				"/tmp/in.jpg",
				"/out/scratch/abc-base.png",
				"/out/scratch/abc-alternate.png",
			],
		]);
	});

	test("each width is one pair, combine, strip job on its own scratch files", () => {
		const { jobs } = hdrPlanOf(hdrSource(1600));
		expect(jobs.map((job) => job.map(([tool]) => tool))).toEqual(
			Array(3).fill([HDR_PAIR, "avifgainmaputil", "exiftool"]),
		);
		for (const [pair, combine, strip] of jobs) {
			expect(combine.slice(2, 4)).toEqual(pair.slice(3, 5));
			expect(strip.at(-1)).toBe(combine[4]);
		}
		expect(new Set(jobs.flatMap(([pair]) => pair.slice(3, 5))).size).toBe(6);
	});

	test("combine with P3 base, PQ alternate and the source headroom", () => {
		const result = hdrPlanOf(hdrSource(1600, 1200, 8));
		const combines = byTool(result, "avifgainmaputil");
		expect(combines).toHaveLength(3);
		for (const command of combines) {
			expect(command[1]).toBe("combine");
			expect(command).toContain("--ignore-profile");
			expect(flag(command, "--cicp-base")).toBe("12/13/6");
			expect(flag(command, "--cicp-alternate")).toBe("12/16/6");
			expect(flag(command, "--max-headroom")).toBe("3.0000");
			expect(flag(command, "--yuv-gain-map")).toBe("400");
			expect(flag(command, "--downscaling")).toBe("2");
			expect(flag(command, "-y")).toBe("420");
			expect(flag(command, "-q")).toBe("82");
			expect(flag(command, "--qgain-map")).toBe("90");
			expect(flag(command, "-s")).toBe("4");
		}
		expect(combines.map((command) => command[4])).toEqual([
			"/out/abc-680w.avif",
			"/out/abc-1360w.avif",
			"/out/abc.avif",
		]);
		expect(result.jobs.flat().some((command) => command[1] === "convert")).toBe(
			false,
		);
	});

	test("combine on every core only when the tool accepts --jobs", () => {
		const combinesWith = (capabilities?: ToolCapabilities) =>
			byTool(hdrPlanOf(hdrSource(1600), capabilities), "avifgainmaputil");
		const threaded = combinesWith({ combineJobs: true });
		const single = combinesWith({ combineJobs: false });
		expect(threaded).toHaveLength(3);
		for (const command of threaded)
			expect(command.slice(-2)).toEqual(["--jobs", "all"]);
		for (const command of single) expect(command).not.toContain("--jobs");
		expect(threaded.map((command) => command.slice(0, -2))).toEqual(single);
		expect(combinesWith()).toEqual(single);
	});

	test("strip every output with exiftool after combining", () => {
		const result = hdrPlanOf(hdrSource(1600));
		const strips = byTool(result, "exiftool");
		expect(strips.map((command) => command.at(-1))).toEqual([
			"/out/abc-680w.avif",
			"/out/abc-1360w.avif",
			"/out/abc.avif",
		]);
		for (const command of strips)
			expect(command.slice(1, 3)).toEqual(["-all=", "-overwrite_original"]);
	});

	test("headroom is expressed in stops and never negative", () => {
		expect(headroomStops(4)).toBe("2.0000");
		expect(headroomStops(0.5)).toBe("0.0000");
	});

	test("the snippet references the original only", () => {
		expect(snippetFor(hdrPlanOf(hdrSource(1600)))).toBe(
			'import imgabc from "./abc.avif";\n\n<Image src={imgabc} alt="" />',
		);
	});
});
