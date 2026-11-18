import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";

type Native = { xxhashBase64Url: (bytes: Uint8Array) => string };
const native = (await import("rollup/dist/native.js" as string)) as Native;

const sha256 = (bytes: Uint8Array) =>
	createHash("sha256").update(bytes).digest("hex");

const candidates = (srcset = "") =>
	srcset
		.split(",")
		.map((entry) => entry.trim().split(/\s+/))
		.filter(([url]) => url)
		.map(([url, descriptor = ""]) => ({ url, descriptor }));

const assert: (condition: unknown, message: string) => asserts condition = (
	condition,
	message,
) => {
	if (!condition) throw new Error(`[hdr proof] ${message}`);
};

const pictureOf = async (dist: string, page: string, alt: string) => {
	const html = await readFile(path.join(dist, page, "index.html"), "utf8");
	const $ = cheerio.load(html);
	const img = $(`picture > img[alt="${alt}"]`).first();
	assert(img.length, `${page}: no picture img with alt "${alt}"`);
	return { $, img, picture: img.parent() };
};

const servedAvif = async (dist: string, page: string, alt: string) => {
	const { $, img, picture } = await pictureOf(dist, page, alt);
	const sources = picture.children("source");
	assert(sources.length === 1, `${page}: expected one <source>`);
	assert(sources.attr("type") === "image/avif", `${page}: source not AVIF`);
	assert(sources.attr("sizes"), `${page}: AVIF source without sizes`);
	const avif = candidates(sources.attr("srcset"));
	assert(
		avif.every(({ descriptor }) => /^\d+w$/.test(descriptor)),
		"w only",
	);
	const fallback = [
		img.attr("src")!,
		...candidates(img.attr("srcset")).map(({ url }) => url),
	];
	for (const url of fallback) {
		assert(url.endsWith(".webp"), `${page}: fallback ${url} is not WebP`);
		assert(existsSync(path.join(dist, url)), `${page}: missing ${url}`);
	}
	const files = await Promise.all(
		avif.map(async ({ url }) => ({
			url,
			sha256: sha256(await readFile(path.join(dist, url))),
		})),
	);
	return {
		files,
		fallback,
		markup: $.html(picture),
		img: img.attr() ?? {},
		href: picture.parent("a").attr("href"),
	};
};

const expectOriginal = async (
	served: Awaited<ReturnType<typeof servedAvif>>,
	source: string,
) => {
	const bytes = new Uint8Array(await readFile(source));
	const digest = sha256(bytes);
	const hash = native.xxhashBase64Url(bytes).slice(0, 8);
	const match = served.files.find((file) => file.sha256 === digest);
	assert(match, `${source} is not served byte-identical`);
	assert(match.url.includes(`.${hash}.`), `${match.url} lacks hash ${hash}`);
	return {
		source: path.basename(source),
		url: match.url,
		hash,
		sha256: digest,
	};
};

export const contentPost = "hdr-proof";
export const bannerPost = "hdr-banner";

export const verifyProof = async (root: string) => {
	const dist = path.join(root, "dist-new");
	const blog = path.join(root, "src/content/blog");
	const content = await servedAvif(dist, contentPost, "HDR image");
	const originals = [
		await expectOriginal(content, path.join(blog, contentPost, "hdr.avif")),
	];
	if (existsSync(path.join(blog, contentPost, "hdr-720w.avif")))
		originals.push(
			await expectOriginal(
				content,
				path.join(blog, contentPost, "hdr-720w.avif"),
			),
		);
	assert(
		content.files.length === originals.length,
		"unexpected AVIF candidates",
	);
	assert(content.href === originals[0].url, "zoom link is not the original");
	const bannerSource = path.join(blog, bannerPost, "banner.avif");
	const banner = await servedAvif(dist, bannerPost, "HDR banner banner");
	const preview = await servedAvif(dist, "", "HDR banner banner");
	const sdr = await pictureOf(dist, contentPost, "SDR image");
	const sdrTypes = sdr.picture
		.children("source")
		.map((_, el) => sdr.$(el).attr("type"))
		.get();
	assert(sdrTypes.join() === "image/avif,image/webp", "SDR sources changed");
	assert(sdr.img.attr("src")?.endsWith(".png"), "SDR fallback changed");
	return {
		content: { originals, fallback: content.fallback, markup: content.markup },
		banner: {
			original: await expectOriginal(banner, bannerSource),
			img: banner.img,
		},
		preview: { original: await expectOriginal(preview, bannerSource) },
	};
};
