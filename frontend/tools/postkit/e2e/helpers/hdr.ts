import { expect, type Locator, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { gainMapAvif } from "../../hdr/fixture";
import { realDirectory } from "./real-post";
import { unmirror } from "./page-source";

const HDR_STEM = "hdrfixture";
export const HDR_ALT = "HDR fixture";

const SIZES = [
	["", 2040, 1360],
	["-680w", 680, 453],
	["-1360w", 1360, 906],
] as const;

export const writeGainMapSet = async () => {
	for (const [suffix, width, height] of SIZES)
		await writeFile(
			path.join(realDirectory, `${HDR_STEM}${suffix}.avif`),
			await gainMapAvif(width, height),
		);
};

export const withHdrSection = (source: string) =>
	source.replace(
		"\n## Images",
		`\nimport hdrFixture from "./${HDR_STEM}.avif";\n\n<Image src={hdrFixture} alt="${HDR_ALT}" />\n\n## Images`,
	);

export const sha256 = (bytes: Uint8Array) =>
	createHash("sha256").update(bytes).digest("hex");

export const presentFiles = (files: string[]) =>
	files.filter((file) => existsSync(path.join(realDirectory, file)));

type PictureFacts = {
	sources: { type: string | null; srcset: string; sizes: string | null }[];
	headroom: string | null;
	currentSrc: string;
	imgSrc: string | null;
};

export const pictureFacts = async (picture: Locator): Promise<PictureFacts> => {
	await picture.scrollIntoViewIfNeeded();
	await expect
		.poll(() => picture.evaluate((node) => node.querySelector("img")!.complete))
		.toBe(true);
	return picture.evaluate((node) => ({
		sources: Array.from(node.querySelectorAll("source")).map((source) => ({
			type: source.getAttribute("type"),
			srcset: source.getAttribute("srcset") ?? "",
			sizes: source.getAttribute("sizes"),
		})),
		headroom: node.getAttribute("data-hdr-headroom"),
		currentSrc: node.querySelector("img")!.currentSrc,
		imgSrc: node.querySelector("img")!.getAttribute("src"),
	}));
};

export const pictureByAlt = (scope: Page | Locator, alt: string) =>
	scope.locator(`picture:has(> img[alt="${alt}"])`).first();

export const servedBytes = async (page: Page, url: string) =>
	new Uint8Array(await (await page.request.get(url)).body());

export const candidateUrls = (srcset: string) =>
	srcset.split(",").map((entry) => entry.trim().split(/\s+/)[0]);

export const unmirrorFacts = (facts: PictureFacts): PictureFacts => ({
	...facts,
	sources: facts.sources.map((source) => ({
		...source,
		srcset: unmirror(source.srcset) ?? "",
	})),
	currentSrc: unmirror(facts.currentSrc) ?? "",
	imgSrc: unmirror(facts.imgSrc ?? undefined) ?? null,
});
