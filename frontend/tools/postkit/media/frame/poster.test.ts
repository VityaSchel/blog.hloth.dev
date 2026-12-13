import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { locate, runOrThrow } from "../toolchain";
import { alternateHeadroomOf } from "../hdr/gain-map";
import { verify } from "../verify";
import { posterFromFrame } from "./index";

const ready = ["ffmpeg", "ffprobe", "avifdec", "exiftool"].every(locate);
const hdrReady =
	ready && ["avconvert", "avifgainmaputil"].every((tool) => locate(tool));
const workspace = await mkdtemp(path.join(tmpdir(), "postkit-frame-poster-"));
const STEP = 7;
const PQ =
	"scale=out_color_matrix=bt2020:out_range=tv,format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv";

const ramp = async (name: string, start = 0, pq = false) => {
	const clip = path.join(workspace, name);
	await runOrThrow([
		...["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i"],
		`color=c=black:s=160x90:r=10:d=3,format=yuv420p,geq=lum='16+(N+${start})*${STEP}':cb=128:cr=128`,
		...(pq ? ["-vf", PQ, "-c:v", "libx265", "-tag:v", "hvc1"] : []),
		...(pq ? ["-x265-params", "log-level=error"] : ["-c:v", "libx264"]),
		clip,
	]);
	return clip;
};

const published = async (source: string, directory: string) => {
	const webm = path.join(directory, "abc.webm");
	await mkdir(directory, { recursive: true });
	await runOrThrow([
		...["ffmpeg", "-v", "error", "-y", "-i", source, "-map_metadata", "-1"],
		...["-c:v", "libsvtav1", "-crf", "30", webm],
	]);
	return webm;
};

const frameOf = async (file: string) => {
	const { channels } = await sharp(file).stats();
	return Math.round(channels[0].mean / (STEP * (255 / 219)));
};

let sdr = "";
let webm = "";
const posts = path.join(workspace, "posts");

beforeAll(async () => {
	if (!ready) return;
	sdr = await ramp("ramp.mp4");
	webm = await published(sdr, posts);
}, 120_000);

afterAll(() => rm(workspace, { recursive: true, force: true }));

const choose = (index: number, upload: string | null, directory = posts) =>
	posterFromFrame({ webm, upload, directory, stem: "abc", index });

describe.skipIf(!ready)("a frame of an SDR clip", () => {
	test("comes from the stored upload, frame-exact, named by its time", async () => {
		for (const index of [0, 1, 12, 29]) {
			const result = await choose(index, sdr);
			expect(result).toMatchObject({
				file: `abc-poster-${index * 100}ms.avif`,
				from: "upload",
				hdr: false,
			});
			const file = path.join(posts, result.file);
			expect(await frameOf(file)).toBe(index);
			expect((await verify(file)).clean).toBe(true);
		}
	}, 120_000);

	test("comes from the WebM when no upload is stored", async () => {
		const result = await choose(17, null);
		expect(result.from).toBe("webm");
		expect(await frameOf(path.join(posts, result.file))).toBe(17);
	}, 60_000);

	test("comes from the WebM when the upload doesn't line up with it", async () => {
		const shifted = await ramp("shifted.mp4", 3);
		const result = await choose(9, shifted);
		expect(result.from).toBe("webm");
		expect(Math.min(...(result.differences ?? [0]))).toBeGreaterThan(0);
		expect(await frameOf(path.join(posts, result.file))).toBe(9);
	}, 60_000);

	test("never overwrites a poster that is already next to the post", async () => {
		const first = await choose(5, sdr);
		const file = path.join(posts, first.file);
		const before = Bun.file(file).lastModified;
		await choose(5, sdr);
		expect(Bun.file(file).lastModified).toBe(before);
	}, 60_000);

	test("refuses a frame past the end", async () => {
		await expect(choose(30, sdr)).rejects.toThrow(/has 30 frames/);
	});
});

describe.skipIf(!hdrReady)("a frame of a PQ clip", () => {
	test("becomes a gain-map poster of that frame", async () => {
		const directory = path.join(workspace, "pq-post");
		const pq = await ramp("ramp-pq.mp4", 0, true);
		const pqWebm = await published(pq, directory);
		const result = await posterFromFrame({
			webm: pqWebm,
			upload: pq,
			directory,
			stem: "abc",
			index: 20,
		});
		const file = path.join(directory, result.file);
		expect(result).toMatchObject({ from: "upload", hdr: true });
		expect(existsSync(file)).toBe(true);
		expect(await alternateHeadroomOf(file)).toBeGreaterThan(0);
		expect((await verify(file)).clean).toBe(true);
	}, 180_000);
});
