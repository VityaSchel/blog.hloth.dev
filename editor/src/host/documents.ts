import { createHash, randomUUID } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { PLAIN_NAME } from "./asset-trash";
import { galleryAssets, galleryFixture } from "./gallery-documents";

const contentRoot = path.resolve(process.cwd(), "src/content");

const COLLECTIONS = ["blog", "drafts"];

const contentDocument = (slug: string): string => {
	const [collection, name = "", ...rest] = slug.split("/");
	if (
		!COLLECTIONS.includes(collection) ||
		rest.length ||
		!PLAIN_NAME.test(name)
	)
		throw new Error(`postkit: refusing to open ${slug}`);
	return path.join(contentRoot, collection, name, "index.mdx");
};

export const resolveDocument = (slug: string): string =>
	galleryFixture(slug) ?? contentDocument(slug);

const refuseGallery = (slug: string) => {
	if (galleryFixture(slug))
		throw new Error(`postkit: ${slug} is a read-only gallery fixture`);
};

export const documentDirectory = (slug: string): string => {
	refuseGallery(slug);
	return path.dirname(contentDocument(slug));
};

export const assetDirectory = (slug: string): string =>
	galleryFixture(slug) ? galleryAssets : documentDirectory(slug);

export const revisionOf = (source: string): string =>
	createHash("sha256").update(source).digest("hex").slice(0, 16);

export const readDocument = async (slug: string): Promise<string> =>
	readFile(resolveDocument(slug), "utf8");

const OWN_WRITE_TTL_MS = 5000;
type OwnWrite = { client: string; at: number };
const ownWrites = new Map<string, Map<string, OwnWrite>>();

export const writerOf = (
	slug: string,
	revision: string,
): string | undefined => {
	const entry = ownWrites.get(slug)?.get(revision);
	return entry && Date.now() - entry.at < OWN_WRITE_TTL_MS
		? entry.client
		: undefined;
};

export const writeDocument = async (
	slug: string,
	source: string,
	client = "",
): Promise<void> => {
	refuseGallery(slug);
	const revisions = ownWrites.get(slug) ?? new Map<string, OwnWrite>();
	for (const [revision, entry] of revisions)
		if (Date.now() - entry.at > OWN_WRITE_TTL_MS) revisions.delete(revision);
	revisions.set(revisionOf(source), { client, at: Date.now() });
	ownWrites.set(slug, revisions);
	const target = resolveDocument(slug);
	const staging = `${target}.postkit-${randomUUID()}.tmp`;
	try {
		await writeFile(staging, source, "utf8");
		await rename(staging, target);
	} catch (error) {
		await rm(staging, { force: true });
		throw error;
	}
};
