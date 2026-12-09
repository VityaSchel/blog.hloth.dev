import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { plan } from "./plan";
import { landedPoster, snippetFor } from "./snippet";
import type { Probe } from "./probe";

const directory = mkdtempSync(path.join(tmpdir(), "postkit-snippet-"));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

const clip: Probe = { path: "/tmp/in.mov", kind: "video", subsampled: true };
const video = plan(clip, directory, "b6c9e8ef7c472466.webm");
const published = (name: string) => path.join(directory, name);
const OUTPUTS = [
	"b6c9e8ef7c472466.webm",
	"b6c9e8ef7c472466-hvc1.mp4",
	"b6c9e8ef7c472466-poster.avif",
].map(published);

describe("the video snippet", () => {
	test("imports the landed poster after the HEVC copy and passes it", () => {
		for (const output of OUTPUTS) writeFileSync(output, "");
		expect(landedPoster(video, OUTPUTS)).toBe("b6c9e8ef7c472466-poster.avif");
		expect(snippetFor(video, OUTPUTS)).toBe(
			[
				'import videob6c9e8ef7c472466 from "./b6c9e8ef7c472466.webm";',
				'import videob6c9e8ef7c472466Hvc1 from "./b6c9e8ef7c472466-hvc1.mp4";',
				'import videob6c9e8ef7c472466Poster from "./b6c9e8ef7c472466-poster.avif";',
				"",
				'<Video src={videob6c9e8ef7c472466} srcHvc1={videob6c9e8ef7c472466Hvc1} poster={videob6c9e8ef7c472466Poster} alt="" />',
			].join("\n"),
		);
	});

	test("leaves the poster out when its file is missing", () => {
		rmSync(OUTPUTS[2], { force: true });
		expect(landedPoster(video, OUTPUTS)).toBeUndefined();
		expect(landedPoster(video, OUTPUTS.slice(0, 2))).toBeUndefined();
		expect(snippetFor(video, OUTPUTS)).toBe(
			[
				'import videob6c9e8ef7c472466 from "./b6c9e8ef7c472466.webm";',
				'import videob6c9e8ef7c472466Hvc1 from "./b6c9e8ef7c472466-hvc1.mp4";',
				"",
				'<Video src={videob6c9e8ef7c472466} srcHvc1={videob6c9e8ef7c472466Hvc1} alt="" />',
			].join("\n"),
		);
	});

	test("an image has no poster", () => {
		const image = plan({ ...clip, kind: "still" }, directory, "abc.avif");
		expect(landedPoster(image, [published("abc.avif")])).toBeUndefined();
	});
});
