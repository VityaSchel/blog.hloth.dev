import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateLargePost } from "../fixtures/generate";
import {
	contentDirectory,
	e2eFrontend,
	e2ePort,
	e2eRoot,
	realPostFixture,
	repoRoot,
	workerScoped,
	writeAtomic,
} from "./paths";
import { copyChanged } from "./disk-copy";
import { copyRealPost, realBaseSlug, realSource } from "./real-post";
import { resetPost } from "./content-sync";
import { writePageMirror } from "./page-source";
import { writeContractPosts } from "./contract-fixtures";
import { copyPreviews } from "./previews";
import { storyMedia } from "./story-media";

const here = path.dirname(fileURLToPath(import.meta.url));

export { e2eFrontend, e2ePort, e2eRoot };
export { syncRoot } from "./root-sync";
export const fixtureSlug = workerScoped("drafts/e2e");
export const largeSlug = workerScoped("drafts/e2e-large");
export const codeSlug = workerScoped("drafts/e2e-code");
export const fixtureDirectory = contentDirectory(fixtureSlug);
const fixtureFile = path.join(fixtureDirectory, "index.mdx");
export const fixtureSource = () =>
	readFile(path.join(here, "../fixtures/post.mdx"), "utf8");

export const bannerSource = path.join(realPostFixture, "banner.avif");

const copyBanner = async (directory: string) => {
	await mkdir(directory, { recursive: true });
	await copyChanged(bannerSource, path.join(directory, "banner.avif"));
};

export const writePost = async (slug: string, source: string) => {
	const directory = contentDirectory(slug);
	await copyBanner(directory);
	await writeAtomic(path.join(directory, "index.mdx"), source);
	await writePageMirror(slug, source);
};

export const writeFixture = async (source?: string) => {
	await copyBanner(fixtureDirectory);
	return resetPost(fixtureSlug, source ?? (await fixtureSource()));
};

export const resetContent = async () => {
	await rm(path.join(e2eFrontend, "src/content"), {
		recursive: true,
		force: true,
	});
	await mkdir(path.join(e2eFrontend, "src/content/blog"), { recursive: true });
	await copyPreviews(path.join(e2eFrontend, "src/content"));
	await writeSeedPosts();
	await writeGalleryPosts();
};

const galleryFixtures = path.join(repoRoot, "editor/src/gallery/fixtures");

export const writeGalleryPosts = async () => {
	for (const file of await readdir(galleryFixtures)) {
		if (!file.endsWith(".mdx")) continue;
		const slug = `drafts/gallery-${path.basename(file, ".mdx")}`;
		const directory = contentDirectory(slug);
		const source = await readFile(path.join(galleryFixtures, file), "utf8");
		await copyBanner(directory);
		for (const [name, from] of Object.entries(storyMedia(source)))
			await copyChanged(from, path.join(directory, name));
		await writeAtomic(path.join(directory, "index.mdx"), source);
	}
};

export const writeSeedPosts = async (scope = (slug: string) => slug) => {
	const source = await fixtureSource();
	const code = await readFile(path.join(here, "../fixtures/code.mdx"), "utf8");
	await writePost(scope("drafts/e2e"), source);
	await writePost(scope("drafts/e2e-large"), generateLargePost(source));
	await writePost(scope("drafts/e2e-code"), code);
	await copyRealPost(scope(realBaseSlug));
	await writePageMirror(scope(realBaseSlug), await realSource());
	await writeContractPosts(scope);
};

export const readFixture = () => readFile(fixtureFile, "utf8");

const waitFor = async (url: string, timeoutMs: number, child: ChildProcess) => {
	const started = Date.now();
	let last = "";
	while (Date.now() - started < timeoutMs) {
		const ended = child.exitCode ?? child.signalCode;
		if (ended !== null)
			throw new Error(`astro dev exited (${ended}) before ${url} was ready`);
		try {
			const response = await fetch(url, {
				signal: AbortSignal.timeout(10_000),
			});
			if (response.ok) return Date.now() - started;
			last = `HTTP ${response.status}`;
		} catch (error) {
			last = String(error);
		}
		await new Promise((r) => setTimeout(r, 250));
	}
	throw new Error(`not ready: ${url} (${last})`);
};

export const startServer = async (): Promise<{
	port: number;
	process: ChildProcess;
}> => {
	const port = e2ePort();
	const child = spawn(
		"bun",
		[
			"--env-file",
			".env.development",
			"--bun",
			"astro",
			"dev",
			"--port",
			String(port),
			"--host",
			"127.0.0.1",
			"--ignore-lock",
		],
		{
			cwd: e2eFrontend,
			stdio: ["ignore", process.env.E2E_SERVER_LOG ? "pipe" : "ignore", "pipe"],
			env: { ...process.env, POSTKIT_E2E: "1", POSTKIT_E2E_ROOT: e2eRoot },
		},
	);
	child.stderr?.on("data", (chunk) => process.stderr.write(`[astro] ${chunk}`));
	child.stdout?.on("data", (chunk) => process.stdout.write(`[astro] ${chunk}`));
	try {
		for (const route of ["", `editor/${fixtureSlug}`])
			await waitFor(`http://127.0.0.1:${port}/${route}`, 90_000, child);
	} catch (error) {
		child.kill("SIGTERM");
		throw error;
	}
	return { port, process: child };
};
