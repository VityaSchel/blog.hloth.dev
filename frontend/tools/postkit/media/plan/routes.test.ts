import { describe, expect, test } from "bun:test";
import { DISPLAY_P3_ICC, plan } from ".";
import type { Probe } from "../probe";
import { HDR_PAIR } from "../hdr/pair";
import { stepsOf } from "../run-plan";

const source = (overrides: Partial<Probe>): Probe => ({
	path: "/tmp/in",
	kind: "still",
	subsampled: true,
	...overrides,
});

const hdr = { width: 1600, height: 1200, headroom: 4 };

describe("plans follow the format decision", () => {
	test("HEIC decodes through ImageIO into a P3 AVIF", () => {
		const result = plan(
			source({ decision: { route: "still", decoder: "imageio" } }),
			"/out",
			"a.avif",
		);
		if (result.kind !== "still") throw new Error("expected a still plan");
		expect(result.decoder).toBe("imageio");
		expect(result.commands[0].slice(0, 3)).toEqual([
			HDR_PAIR,
			"sdr",
			"/tmp/in",
		]);
		const encode = result.commands[1];
		expect(encode[0]).toBe("avifenc");
		expect(encode[encode.indexOf("--cicp") + 1]).toBe("12/13/6");
		expect(encode[encode.indexOf("--icc") + 1]).toBe(DISPLAY_P3_ICC);
		expect(encode.at(-1)).toBe("/out/a.avif");
	});

	test("every HDR source, gain-map AVIF included, re-encodes every width", () => {
		const result = plan(
			source({ hdr, decision: { route: "hdr" } }),
			"/out",
			"a.avif",
		);
		if (result.kind !== "hdr") throw new Error("expected an HDR plan");
		expect(result.jobs.every((job) => job[0][0] === HDR_PAIR)).toBe(true);
		expect(result.jobs.flat().some(([tool]) => tool === "cp")).toBe(false);
		expect(stepsOf(result)).toEqual(["680 px", "1360 px", "full size"]);
		expect(result.outputs[0]).toBe("/out/a.avif");
	});

	test("a JPEG source caps the gain map at ImageIO's headroom", () => {
		const result = plan(
			source({ hdr, decision: { route: "hdr" } }),
			"/out",
			"a.avif",
		);
		if (result.kind !== "hdr") throw new Error("expected an HDR plan");
		expect(result.headroom).toEqual({ stops: 2, exact: false });
	});

	test("a gain-map AVIF ImageIO can't read is tone mapped by avifgainmaputil", () => {
		const result = plan(
			source({
				hdr: { width: 1600, height: 1200, headroom: 2 ** 2.3 },
				gainMap: {
					stops: 2.3,
					tonemap: { width: 1600, height: 1200, primaries: 1 },
				},
				decision: { route: "hdr" },
			}),
			"/out",
			"a.avif",
		);
		if (result.kind !== "hdr") throw new Error("expected an HDR plan");
		expect(result.headroom).toEqual({ stops: 2.3, exact: true });
		const [small, , full] = result.jobs;
		expect(full.map(([tool, verb]) => `${tool} ${verb}`)).toEqual([
			"avifgainmaputil tonemap",
			"avifgainmaputil tonemap",
			"avifgainmaputil combine",
			"exiftool -all=",
		]);
		expect(full[1].slice(4, 6)).toEqual(["--headroom", "2.3000"]);
		expect(small.filter(([tool]) => tool === "magick")).toHaveLength(2);
		const combine = full[2];
		expect(combine[combine.indexOf("--cicp-base") + 1]).toBe("1/13/6");
		expect(combine[combine.indexOf("--cicp-alternate") + 1]).toBe("1/16/6");
		expect(result.jobs.flat().some(([tool]) => tool === HDR_PAIR)).toBe(false);
	});

	test("an SDR AVIF re-encodes through ImageIO, never a byte copy", () => {
		const result = plan(
			source({ decision: { route: "still", decoder: "imageio" } }),
			"/out",
			"a.avif",
		);
		expect(result.kind).toBe("still");
		if (result.kind !== "still") return;
		expect(result.commands[0][0]).toBe(HDR_PAIR);
		expect(result.commands[1][0]).toBe("avifenc");
		expect(result.commands.flat()).not.toContain("exiftool");
		expect(stepsOf(result)).toEqual(["decoding", "encoding"]);
	});

	test("an SDR AVIF carries lower-quality passes that only run if it grew, HEIC does not", () => {
		const avif = plan(
			source({
				mimeType: "image/avif",
				decision: { route: "still", decoder: "imageio" },
			}),
			"/out",
			"a.avif",
		);
		if (avif.kind !== "still") throw new Error("expected a still plan");
		expect(avif.shrink?.source).toBe("/tmp/in");
		const qualities = avif.shrink!.commands.map(
			(command) => command[command.indexOf("-q") + 1],
		);
		expect(qualities).toEqual(["72", "62", "52"]);
		for (const command of avif.shrink!.commands)
			expect(command[command.indexOf("--icc") + 1]).toBe(DISPLAY_P3_ICC);
		expect(
			avif.shrink!.commands.every(
				(command) => command.at(-1) === "/out/a.avif",
			),
		).toBe(true);
		const heic = plan(
			source({
				mimeType: "image/heic",
				decision: { route: "still", decoder: "imageio" },
			}),
			"/out",
			"a.avif",
		);
		expect(heic.kind === "still" && heic.shrink).toBeFalsy();
	});

	test("JPEG decodes through ImageMagick into a scratch PNG, never a pipe", () => {
		const result = plan(
			source({ decision: { route: "still", decoder: "magick" } }),
			"/out",
			"a.avif",
		);
		if (result.kind !== "still") throw new Error("expected a still plan");
		expect(result.commands[0][0]).toBe("magick");
		expect(result.commands[0].at(-1)).toBe("/out/scratch/a.png");
		expect(result.commands[1].slice(0, 2)).toEqual([
			"avifenc",
			"/out/scratch/a.png",
		]);
		expect(result.scratch).toBe("/out/scratch");
		expect(stepsOf(result)).toEqual(["decoding", "encoding"]);
	});
});
