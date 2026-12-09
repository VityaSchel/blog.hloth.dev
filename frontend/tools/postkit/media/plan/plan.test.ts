import { describe, expect, test } from "bun:test";
import {
	colorSpaceOf,
	convertsToDisplayP3,
	DISPLAY_P3_ICC,
	plan,
	type Plan,
} from "../plan";
import { snippetFor } from "../snippet";
import type { Probe } from "../probe";

const still = (overrides: Partial<Probe> = {}): Probe => ({
	path: "/tmp/in.jpg",
	kind: "still",
	subsampled: true,
	...overrides,
});

const commandsOf = (result: Plan) => {
	if (result.kind === "hdr") throw new Error("expected a still or video plan");
	return result.commands;
};

describe("colour space detection", () => {
	test("recognises Display P3 profiles", () => {
		expect(
			colorSpaceOf(
				still({ iccDescription: "DCI-P3 D65 Gamut with sRGB Transfer" }),
			),
		).toBe("display-p3");
	});

	test("recognises sRGB profiles", () => {
		expect(colorSpaceOf(still({ iccDescription: "sRGB IEC61966-2.1" }))).toBe(
			"srgb",
		);
	});

	test("falls back to sRGB when there is no profile", () => {
		expect(colorSpaceOf(still())).toBe("srgb");
	});

	test("converts any other profile into Display P3", () => {
		for (const iccDescription of [
			"Generic RGB Profile",
			"Adobe RGB (1998)",
			"Color LCD",
			"uRGB",
		]) {
			const probe = still({ iccDescription });
			expect(convertsToDisplayP3(probe)).toBe(true);
			expect(colorSpaceOf(probe)).toBe("display-p3");
		}
		for (const iccDescription of [undefined, "sRGB IEC61966-2.1", "Display P3"])
			expect(convertsToDisplayP3(still({ iccDescription }))).toBe(false);
	});
});

describe("still plans", () => {
	test("bake orientation in and tag colour without an ICC profile", () => {
		const result = plan(still({ iccDescription: "sRGB" }), "/out", "a.avif");
		const [decode, encode] = commandsOf(result);
		expect(decode).toContain("-auto-orient");
		expect(encode).toContain("--cicp");
		expect(encode[encode.indexOf("-d") + 1]).toBe("8");
		expect(encode[encode.indexOf("--cicp") + 1]).toBe("1/13/6");
		expect(encode).not.toContain("--icc");
	});

	test("embed the Display P3 profile beside the P3 nclx tag", () => {
		const result = plan(
			still({ iccDescription: "Display P3" }),
			"/out",
			"a.avif",
		);
		const [, encode] = commandsOf(result);
		expect(encode[encode.indexOf("--cicp") + 1]).toBe("12/13/6");
		expect(encode[encode.indexOf("--icc") + 1]).toBe(DISPLAY_P3_ICC);
		expect(encode.at(-1)).toBe("/out/a.avif");
	});

	test("convert foreign profiles while decoding, then tag the result P3", () => {
		const result = plan(
			still({ iccDescription: "Generic RGB Profile" }),
			"/out",
			"a.avif",
		);
		const [decode, encode] = commandsOf(result);
		expect(decode.slice(2, 5)).toEqual([
			"-auto-orient",
			"-profile",
			DISPLAY_P3_ICC,
		]);
		expect(encode[encode.indexOf("--cicp") + 1]).toBe("12/13/6");
		expect(encode[encode.indexOf("--icc") + 1]).toBe(DISPLAY_P3_ICC);
		for (const iccDescription of [undefined, "sRGB", "Display P3"]) {
			const [plain] = commandsOf(
				plan(still({ iccDescription }), "/o", "a.avif"),
			);
			expect(plain).not.toContain("-profile");
		}
	});

	test("ship the 480-byte Display P3 profile", async () => {
		const icc = await Bun.file(DISPLAY_P3_ICC).bytes();
		expect(icc.length).toBe(480);
		expect(Buffer.from(icc.subarray(36, 40)).toString("latin1")).toBe("acsp");
	});

	test("use 4:2:0 for subsampled photos and 4:4:4 for screenshots", () => {
		const photo = plan(still({ subsampled: true }), "/out", "a.avif");
		const screenshot = plan(still({ subsampled: false }), "/out", "a.avif");
		const chroma = (commands: string[][]) =>
			commands[1][commands[1].indexOf("-y") + 1];
		expect(chroma(commandsOf(photo))).toBe("420");
		expect(chroma(commandsOf(screenshot))).toBe("444");
	});
});

describe("video plans", () => {
	const result = plan(
		still({ kind: "video", path: "/tmp/in.mov" }),
		"/out",
		"a.webm",
	);

	test("strip container metadata on every output", () => {
		for (const command of commandsOf(result)) {
			expect(command).toContain("-map_metadata");
			expect(command[command.indexOf("-map_metadata") + 1]).toBe("-1");
			expect(command).toContain("+bitexact");
		}
	});

	test("produce a webm, an hvc1 mp4 and a poster", () => {
		if (result.kind !== "video") throw new Error("expected a video plan");
		expect(result.output).toEndWith(".webm");
		expect(result.hevcOutput).toEndWith("-hvc1.mp4");
		expect(result.posterOutput).toEndWith("-poster.avif");
	});
});

describe("snippets", () => {
	test("images import once and render with an empty alt", () => {
		const result = plan(still(), "/out", "abc123.avif");
		expect(snippetFor(result)).toBe(
			'import imgabc123 from "./abc123.avif";\n\n<Image src={imgabc123} alt="" />',
		);
	});

	test("videos wire up the Safari fallback", () => {
		const result = plan(still({ kind: "video" }), "/out", "abc123.webm");
		expect(snippetFor(result)).toContain("srcHvc1={videoabc123Hvc1}");
	});
});
