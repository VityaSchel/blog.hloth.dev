import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { avifColourOf } from "../../../../src/lib/images/avif-colour";
import { waitForSaved } from "../helpers/editor";
import { avifFiles } from "../helpers/media";
import { holdMediaQueue } from "../helpers/media-lock";
import { resetRealPostMedia } from "../helpers/hdr-editor";
import {
	caretAtParagraphEnd,
	openRealPost,
	realDirectory,
} from "../helpers/real-post";
import {
	expectAdded,
	figureOf,
	inputPath,
	inputsRoot,
	pickThroughPalette,
} from "../helpers/serial-uploads";

const P3_ORIGINAL = path.join(
	homedir(),
	"Library/Application Support/postkit/originals/i-am-21/9e05311914ab8f26-upload.jpg",
);
const INPUT = "display-p3-photo.jpg";
const KEPT_CHROMA = 0.97;
const SRGB_DISPLAY = "/System/Library/ColorSync/Profiles/sRGB Profile.icc";

holdMediaQueue();
test.describe.configure({ timeout: 240_000 });
test.use({
	launchOptions: {
		firefoxUserPrefs: {
			"dom.events.testing.asyncClipboard": true,
			"gfx.color_management.mode": 2,
			"gfx.color_management.display_profile": SRGB_DISPLAY,
		},
	},
});
test.skip(!existsSync(P3_ORIGINAL), "needs the author's Display P3 original");

type Pixels = { data: Buffer; width: number; height: number };

const pixels = async (
	input: Buffer | Uint8Array,
	size?: { width: number; height: number },
	ignoreIcc = false,
): Promise<Pixels> => {
	let pipeline = sharp(input, { ignoreIcc }).rotate();
	if (size) pipeline = pipeline.resize({ ...size, fit: "fill" });
	const { data, info } = await pipeline
		.removeAlpha()
		.toColourspace("srgb")
		.raw()
		.toBuffer({ resolveWithObject: true });
	return { data, width: info.width, height: info.height };
};

const linear = (value: number) => {
	const c = value / 255;
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const lab = (r: number, g: number, b: number) => {
	const [R, G, B] = [linear(r), linear(g), linear(b)];
	const f = (t: number) =>
		t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29;
	const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
	const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
	const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
	return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};

const labAt = ({ data }: Pixels, offset: number) =>
	lab(data[offset], data[offset + 1], data[offset + 2]);

const colourAgainst = (reference: Pixels, candidate: Pixels) => {
	let referenceChroma = 0;
	let testChroma = 0;
	let difference = 0;
	const count = reference.width * reference.height;
	for (let offset = 0; offset < count * 3; offset += 3) {
		const [l1, a1, b1] = labAt(reference, offset);
		const [l2, a2, b2] = labAt(candidate, offset);
		referenceChroma += Math.hypot(a1, b1);
		testChroma += Math.hypot(a2, b2);
		difference += Math.hypot(l2 - l1, a2 - a1, b2 - b1);
	}
	return { chroma: testChroma / referenceChroma, deltaE: difference / count };
};

const previewOf = async (page: Page, stem: string) => {
	const image = figureOf(page, stem).locator("img").first();
	await image.scrollIntoViewIfNeeded();
	await expect(image).toHaveJSProperty("complete", true);
	const url = await image.evaluate((node: HTMLImageElement) => node.currentSrc);
	const response = await page.request.get(url);
	expect(response.ok(), url).toBe(true);
	return { image, url, bytes: await response.body() };
};

let before: string[] = [];

test.beforeAll(async () => {
	await mkdir(inputsRoot, { recursive: true });
	await copyFile(P3_ORIGINAL, inputPath(INPUT));
});

test.beforeEach(async ({ page }) => {
	before = await avifFiles(realDirectory);
	await page.setViewportSize({ width: 720, height: 900 });
	await openRealPost(page);
});

test.afterEach(async ({ page }) => {
	await waitForSaved(page).catch(() => undefined);
	const created = (await avifFiles(realDirectory)).filter(
		(name) => !before.includes(name),
	);
	await resetRealPostMedia(page, created);
});

test("r · a Display P3 photo keeps its colour from upload to preview", async ({
	page,
}) => {
	const { response } = await pickThroughPalette(page, [inputPath(INPUT)]);
	const result = await expectAdded(page, INPUT, response);
	const [file] = result.files;
	const avif = await readFile(path.join(realDirectory, file));
	expect(avifColourOf(avif)).toEqual({
		nclx: { primaries: 12, transfer: 13, matrix: 6, fullRange: true },
		icc: true,
	});
	expect((await sharp(avif).metadata()).icc?.length).toBe(480);

	const stem = file.replace(".avif", "");
	const preview = await previewOf(page, stem);
	expect(preview.url).toContain("/_image?");
	const transformed = await pixels(preview.bytes);
	const size = { width: transformed.width, height: transformed.height };
	const source = await readFile(inputPath(INPUT));
	const reference = await pixels(source, size);
	const kept = colourAgainst(reference, transformed);
	const unmanaged = colourAgainst(reference, await pixels(avif, size, true));
	test.info().annotations.push({
		type: "colour",
		description: JSON.stringify({ url: preview.url, kept, unmanaged }),
	});
	expect(kept.chroma).toBeGreaterThanOrEqual(KEPT_CHROMA);
	expect(kept.chroma).toBeLessThanOrEqual(1.03);
	expect(unmanaged.chroma).toBeLessThan(KEPT_CHROMA);

	await caretAtParagraphEnd(page, "Xerum, quo qui aut");
	await page.mouse.move(0, 0);
	await expect(
		page.locator(".postkit-component:is(.is-selected, .is-picked)"),
	).toHaveCount(0);
	await preview.image.scrollIntoViewIfNeeded();
	const screenshot = await preview.image.screenshot();
	await test
		.info()
		.attach("preview", { body: screenshot, contentType: "image/png" });
	const shot = await pixels(screenshot);
	const shown = colourAgainst(
		await pixels(source, { width: shot.width, height: shot.height }),
		shot,
	);
	test.info().annotations.push({
		type: "screenshot",
		description: JSON.stringify(shown),
	});
	expect(shown.chroma).toBeGreaterThanOrEqual(KEPT_CHROMA);
});
