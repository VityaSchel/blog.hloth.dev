import { describe, expect, test } from "bun:test";
import { plan, type VideoPlan } from "../plan";
import { POSTER_QUALITY } from "../plan/poster";
import type { Probe } from "../probe";
import { framePosterPlan } from "./plan";
import { seekArgs } from "./times";

const INPUT = seekArgs("/originals/a-upload.mov", 12.345);
const SETTINGS = {
	quality: 82,
	gainMapQuality: 90,
	speed: 4,
	crf: 30,
	audioBitrate: "128k",
};

const frame = (transfer?: "pq" | "hlg") =>
	framePosterPlan({
		input: INPUT,
		output: "/scratch/a-poster-12345ms.avif",
		...(transfer ? { transfer } : {}),
		settings: SETTINGS,
		scratch: "/scratch/hdr",
		capabilities: { combineJobs: true },
	});

const upload = (transfer?: "pq" | "hlg"): VideoPlan => {
	const probe: Probe = {
		path: "/originals/a-upload.mov",
		kind: "video",
		subsampled: true,
		streams: { hasAudio: false, ...(transfer ? { transfer } : {}) },
	};
	const result = plan(probe, "/out", "a.webm", SETTINGS, { combineJobs: true });
	if (result.kind !== "video") throw new Error("expected a video plan");
	return result;
};

const withoutPaths = (command: string[]) =>
	command.filter((arg) => !arg.startsWith("/") && !INPUT.includes(arg));

describe("an SDR frame", () => {
	test("is the upload's plain poster command, seeking after -i", () => {
		const result = frame();
		expect(result.hdrPoster).toBeUndefined();
		expect(result.fallback.slice(0, 2)).toEqual(["ffmpeg", "-y"]);
		expect(result.fallback.slice(2, 8)).toEqual(INPUT);
		expect(withoutPaths(result.fallback)).toEqual(
			withoutPaths(upload().commands[2]),
		);
		expect(result.fallback.at(-1)).toBe("/scratch/a-poster-12345ms.avif");
	});
});

describe.each(["pq", "hlg"] as const)("a %s frame", (transfer) => {
	const result = frame(transfer);
	const hdr = result.hdrPoster!;
	const reference = upload(transfer).hdrPoster!;

	test("seeks the ProRes frame and starts it at 0 for avconvert", () => {
		const [first] = hdr.commands;
		expect(first.slice(2, 8)).toEqual(INPUT);
		const flag = first.indexOf("-avoid_negative_ts");
		expect(first.slice(flag, flag + 2)).toEqual([
			"-avoid_negative_ts",
			"make_zero",
		]);
	});

	test("runs the upload's gain-map pipeline with its settings", () => {
		expect(hdr.commands.map(([tool]) => tool)).toEqual(
			reference.commands.map(([tool]) => tool),
		);
		const combine = hdr.commands.find((command) =>
			command.includes("combine"),
		)!;
		const expected = reference.commands.find((command) =>
			command.includes("combine"),
		)!;
		expect(withoutPaths(combine)).toEqual(withoutPaths(expected));
		expect(combine).toContain(String(POSTER_QUALITY.quality));
	});

	test("falls back to the plain poster of that frame", () => {
		expect(result.fallback.slice(2, 8)).toEqual(INPUT);
	});
});
