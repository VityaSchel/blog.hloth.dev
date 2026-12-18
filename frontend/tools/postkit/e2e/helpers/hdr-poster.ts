import { expect, type Locator, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import sharp, { type Sharp } from "sharp";
import type { UploadResponse } from "blog.hloth.dev-editor/src/media/protocol";
import { armChooser } from "./file-chooser";
import { caretAtParagraphEnd } from "./real-post";
import { uploadCard } from "./upload";
import { inputsRoot, SERIAL_UPLOAD_TIMEOUT } from "./serial-uploads";

const run = promisify(execFile);

export const HDR_CLIP = "hdr-poster-clip.mp4";

export const buildHdrClip = async () => {
	const directory = path.join(inputsRoot, "hdr-poster");
	await mkdir(directory, { recursive: true });
	const frame = path.join(directory, "frame.png");
	const clip = path.join(directory, HDR_CLIP);
	await run("magick", [
		"-size",
		"640x360",
		"gradient:black-white",
		"(",
		"-size",
		"200x120",
		"xc:rgb(60%,20%,20%)",
		")",
		"-geometry",
		"+40+40",
		"-composite",
		"-depth",
		"16",
		frame,
	]);
	await run("ffmpeg", [
		"-v",
		"error",
		"-y",
		"-loop",
		"1",
		"-i",
		frame,
		"-t",
		"1",
		"-r",
		"10",
		"-vf",
		"scale=out_color_matrix=bt2020:out_range=tv,format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=smpte2084:colorspace=bt2020nc:range=tv",
		"-c:v",
		"libx265",
		"-tag:v",
		"hvc1",
		"-x265-params",
		"log-level=error",
		clip,
	]);
	return clip;
};

export const SDR_CLIP = "sdr-poster-clip.mp4";

export const buildSdrClip = async () => {
	const directory = path.join(inputsRoot, "sdr-poster");
	await mkdir(directory, { recursive: true });
	const clip = path.join(directory, SDR_CLIP);
	await run("ffmpeg", [
		...["-v", "error", "-y", "-f", "lavfi"],
		...["-i", "testsrc2=s=640x360:d=1:r=10", "-c:v", "libx264"],
		...["-threads", "1", "-pix_fmt", "yuv420p"],
		...["-fflags", "+bitexact", "-flags:v", "+bitexact", clip],
	]);
	return clip;
};

export const pickVideo = async (page: Page, file: string, anchor: string) => {
	await caretAtParagraphEnd(page, anchor);
	await page.keyboard.type("/vid");
	const palette = page.getByRole("dialog", { name: "Insert" });
	await expect(palette).toBeVisible();
	const { picked } = await armChooser(page);
	const response = page.waitForResponse(
		(answer) =>
			answer.request().method() === "POST" &&
			new URL(answer.url()).pathname === "/_editor/media",
		{ timeout: SERIAL_UPLOAD_TIMEOUT },
	);
	await palette
		.getByRole("option", { name: /^Video/ })
		.first()
		.click();
	await (await picked).setFiles(file);
	const result = (await (await response).json()) as UploadResponse;
	expect(result, JSON.stringify(result)).toMatchObject({ status: "ok" });
	await expect(uploadCard(page, path.basename(file))).toHaveCount(0);
	if (result.status !== "ok") throw new Error(result.message);
	return result;
};

const field = (text: string, label: string) =>
	new RegExp(`${label}\\s*:\\s*(.+)`).exec(text)?.[1].trim() ?? "";

export const posterTags = async (file: string) => {
	const { stdout: info } = await run("avifdec", ["--info", file]);
	const { stdout: gainMap } = await run("avifgainmaputil", [
		"printmetadata",
		file,
	]);
	const { stdout: boxes } = await run("exiftool", ["-a", "-s", file]);
	const cicp = ["Color Primaries", "Transfer Char\\.", "Matrix Coeffs\\."].map(
		(label) => field(info, label),
	);
	return {
		resolution: field(info, "Resolution"),
		depth: field(info, "Bit Depth"),
		cicp: cicp.join("/"),
		icc: field(info, "ICC Profile"),
		headroom: Number(field(gainMap, "Alternate headroom").split(" ")[0]),
		alternateTransfer: [
			...boxes.matchAll(/TransferCharacteristics\s*:\s*(.+)/g),
		]
			.map((match) => match[1].trim())
			.at(1),
	};
};

export const expectPosterForm = (
	source: string,
	[video, hvc1, poster]: string[],
	[webm, mp4, avif]: string[],
) => {
	expect(poster, "the poster import is named after the video").toBe(
		`${video}Poster`,
	);
	expect(source).toContain(
		[
			`import ${video} from "./${webm}";`,
			`import ${hvc1} from "./${mp4}";`,
			`import ${poster} from "./${avif}";`,
			"",
			`<Video src={${video}} srcHvc1={${hvc1}} poster={${poster}} alt="" />`,
		].join("\n"),
	);
};

const cornerMean = async (image: Sharp): Promise<number[]> => {
	const { width = 0, height = 0 } = await image.metadata();
	const crop = {
		left: Math.round(width * 0.1),
		top: Math.round(height * 0.1),
		width: Math.round(width * 0.35),
		height: Math.round(height * 0.35),
	};
	const { data, info } = await image
		.extract(crop)
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });
	const sums = [0, 0, 0];
	for (let index = 0; index < data.length; index += info.channels)
		for (let channel = 0; channel < 3; channel++)
			sums[channel] += data[index + channel];
	return sums.map((sum) => sum / (data.length / info.channels));
};

export const shownMean = async (video: Locator) =>
	cornerMean(sharp(await video.screenshot()));

export const baseMean = (file: string) => cornerMean(sharp(file));

export const posterDecodes = (video: Locator) =>
	video.evaluate(async (element: HTMLVideoElement) => {
		const image = new Image();
		image.src = element.poster;
		await image.decode();
		return [image.naturalWidth, image.naturalHeight];
	});
