import { readFileSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fixturesRoot, realPostFixture, repoRoot } from "./paths";
import { syncRoot } from "./root-sync";
import { copyChanged } from "./disk-copy";
import { copyPreviews } from "./previews";
import { storyMedia } from "./story-media";
import {
	CONTRACT_FIXTURES,
	contractSource,
	copyContractMedia,
	type ContractFixtureName,
} from "./contract-fixtures";

export const TRY_PREFIX = "postkit-try-";
export const REAL_POST_SLUG = "drafts/markdown";
const MARKER = "try.json";
const galleryFixtures = path.join(repoRoot, "editor/src/gallery/fixtures");

export type TryMarker = {
	pid: number;
	port: number;
	started: string;
	server?: number;
};

const stamp = (date = new Date()) =>
	new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
		.toISOString()
		.slice(0, 19)
		.replace("T", "_")
		.replaceAll(":", "-");

export const newTryRoot = (parent = tmpdir()) =>
	path.join(parent, `${TRY_PREFIX}${stamp()}-${process.pid}`);

export const tryContent = (root: string, slug = "") =>
	path.join(root, "frontend/src/content", slug);

export const tryPostFile = (root: string, slug = REAL_POST_SLUG) =>
	path.join(tryContent(root, slug), "index.mdx");

const writePost = async (
	root: string,
	slug: string,
	source: string,
	media: Record<string, string>,
) => {
	const directory = tryContent(root, slug);
	await mkdir(directory, { recursive: true });
	for (const [name, from] of Object.entries(media))
		await copyChanged(from, path.join(directory, name));
	await writeFile(path.join(directory, "index.mdx"), source);
};

const realMedia = async () => {
	const entries = await readdir(realPostFixture, { withFileTypes: true });
	return Object.fromEntries(
		entries
			.filter((entry) => entry.isFile() && entry.name !== "index.mdx")
			.map((entry) => [entry.name, path.join(realPostFixture, entry.name)]),
	);
};

const banner = { "banner.avif": path.join(realPostFixture, "banner.avif") };

export const writeTryPosts = async (root: string) => {
	await rm(tryContent(root), { recursive: true, force: true });
	await mkdir(tryContent(root, "blog"), { recursive: true });
	await copyPreviews(tryContent(root));
	const real = await readFile(path.join(realPostFixture, "index.mdx"), "utf8");
	await writePost(root, REAL_POST_SLUG, real, await realMedia());
	const post = await readFile(path.join(fixturesRoot, "post.mdx"), "utf8");
	await writePost(root, "drafts/e2e", post, banner);
	for (const name of Object.keys(CONTRACT_FIXTURES) as ContractFixtureName[]) {
		await copyContractMedia(name, tryContent(root, `drafts/${name}`));
		await writePost(root, `drafts/${name}`, await contractSource(name), {});
	}
	const slugs = [REAL_POST_SLUG, "drafts/e2e", "drafts/blocks"];
	for (const file of await readdir(galleryFixtures)) {
		if (!file.endsWith(".mdx")) continue;
		const slug = `drafts/gallery-${path.basename(file, ".mdx")}`;
		const source = await readFile(path.join(galleryFixtures, file), "utf8");
		await writePost(root, slug, source, { ...banner, ...storyMedia(source) });
		slugs.push(slug);
	}
	return slugs;
};

export const prepareTryRoot = async (root = newTryRoot()) => {
	await syncRoot(root);
	await mkdir(path.join(root, "originals"), { recursive: true });
	await writeTryPosts(root);
	return root;
};

export const writeMarker = (root: string, marker: TryMarker) =>
	writeFile(path.join(root, MARKER), JSON.stringify(marker, null, "\t"));

export const readMarker = (root: string): TryMarker | null => {
	try {
		return JSON.parse(readFileSync(path.join(root, MARKER), "utf8"));
	} catch {
		return null;
	}
};

export const tryRoots = async (parent = tmpdir()) =>
	(await readdir(parent))
		.filter((name) => name.startsWith(TRY_PREFIX))
		.map((name) => path.join(parent, name));
