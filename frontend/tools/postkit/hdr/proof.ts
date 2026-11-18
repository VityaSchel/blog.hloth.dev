import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { gainMapAvif } from "./fixture";
import { bannerPost, contentPost, verifyProof } from "./proof-verify";

process.env.POSTKIT_E2E_ROOT ??= fileURLToPath(
	new URL("../../../node_modules/.cache/postkit-hdr-root", import.meta.url),
);
const { bannerSource, e2eFrontend, syncRoot } = await import(
	"../e2e/helpers/server"
);

const frontmatter = (title: string, banner: string) => `---
title: "${title}"
excerpt: "Build proof for gain-map AVIF delivery."
category: "tutorial"
readTime: 1
banner: "./${banner}"
bannerAlt: "${title} banner"
createdAt: "2026-01-01T00:00:00+00:00"
---
`;

const contentBody = `
import banner from "./banner.avif";
import hdr from "./hdr.avif";

<Image src={banner} alt="SDR image">
	SDR caption
</Image>

<Image src={hdr} alt="HDR image">
	HDR caption
</Image>
`;

type ProofSources = { gainMap?: string; variant?: string };

const writeSource = async (target: string, source?: string, width = 1440) => {
	if (source) return copyFile(source, target);
	await writeFile(target, await gainMapAvif(width, (width * 2) / 3));
};

const prepareRoot = async ({ gainMap, variant }: ProofSources = {}) => {
	await syncRoot();
	const content = path.join(e2eFrontend, "src/content");
	await rm(content, { recursive: true, force: true });
	const post = path.join(content, "blog", contentPost);
	const hdrBanner = path.join(content, "blog", bannerPost);
	await mkdir(post, { recursive: true });
	await mkdir(hdrBanner, { recursive: true });
	await mkdir(path.join(content, "drafts"), { recursive: true });
	await copyFile(bannerSource, path.join(post, "banner.avif"));
	await writeSource(path.join(post, "hdr.avif"), gainMap);
	if (variant || !gainMap)
		await writeSource(path.join(post, "hdr-720w.avif"), variant, 720);
	await writeSource(path.join(hdrBanner, "banner.avif"), gainMap, 1200);
	await writeFile(
		path.join(post, "index.mdx"),
		frontmatter("HDR proof", "banner.avif") + contentBody,
	);
	await writeFile(
		path.join(hdrBanner, "index.mdx"),
		frontmatter("HDR banner", "banner.avif") + "\nA gain-map banner.\n",
	);
};

const buildRoot = (log: string) =>
	new Promise<void>((resolve, reject) => {
		const output = createWriteStream(log);
		const child = spawn(
			"bun",
			["--env-file", ".env.production", "--bun", "astro", "build"],
			{ cwd: e2eFrontend, stdio: ["ignore", "pipe", "pipe"] },
		);
		child.stdout.pipe(output);
		child.stderr.pipe(output);
		child.on("exit", (code) =>
			code === 0 ? resolve() : reject(new Error(`astro build exited ${code}`)),
		);
	});

if (import.meta.main) {
	const [gainMap, variant] = process.argv.slice(2);
	await prepareRoot({ gainMap, variant });
	await buildRoot(path.join(e2eFrontend, "hdr-proof-build.log"));
	console.log(JSON.stringify(await verifyProof(e2eFrontend), null, "\t"));
}
