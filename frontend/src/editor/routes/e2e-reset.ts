import type { APIRoute } from "astro";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
	resolveDocument,
	revisionOf,
} from "blog.hloth.dev-editor/src/host/documents";
import { invalidateSession } from "blog.hloth.dev-editor/src/host/session";
import { contentDigest } from "../../../tools/postkit/e2e/helpers/xxh64";
import { invalidateDocument, refreshContent } from "../server/content-refresh";

export const prerender = false;

const SYNC_TIMEOUT_MS = 30_000;
const POLL_MS = 20;
const RETOUCH_MS = 1_500;
const PERTURB_TIMEOUT_MS = 5_000;
const DRAFT = /^drafts\/[\w-]+$/;

type ResetRequest = { slug?: unknown; source?: unknown };

const storedDigest = async (slug: string) => {
	const [collection, id] = slug.split("/") as ["drafts", string];
	const { getEntry } = await import("astro:content");
	const entry = (await getEntry(collection, id)?.catch(() => undefined)) as
		| { digest?: string }
		| undefined;
	return entry?.digest;
};

const writeAtomic = async (file: string, text: string) => {
	await mkdir(path.dirname(file), { recursive: true });
	const staging = path.join(
		path.dirname(file),
		`.${path.basename(file)}.e2e-reset.tmp`,
	);
	await writeFile(staging, text);
	await rename(staging, file);
};

const pause = () => new Promise((resolve) => setTimeout(resolve, POLL_MS));

const waitForDigest = async (slug: string, digest: string, until: number) => {
	while (Date.now() < until) {
		if ((await storedDigest(slug)) === digest) return;
		await pause();
	}
};

const forceResync = async (slug: string, file: string, disk: string) => {
	const perturbed = `${disk}\n`;
	await writeAtomic(file, perturbed);
	await refreshContent();
	await waitForDigest(
		slug,
		contentDigest(perturbed),
		Date.now() + PERTURB_TIMEOUT_MS,
	);
	await writeAtomic(file, disk);
	await refreshContent();
};

const waitForStore = async (slug: string, file: string) => {
	const started = Date.now();
	let touched = started;
	let retouches = 0;
	for (;;) {
		const disk = await readFile(file, "utf8");
		const stored = await storedDigest(slug);
		if (stored === contentDigest(disk))
			return { disk, synced: true, retouches };
		const now = Date.now();
		if (now - started > SYNC_TIMEOUT_MS)
			return { disk, synced: false, stored, retouches };
		if (now - touched > RETOUCH_MS) {
			await forceResync(slug, file, disk);
			touched = Date.now();
			retouches += 1;
		}
		await pause();
	}
};

export const POST: APIRoute = async ({ request }) => {
	const { slug, source } = (await request.json()) as ResetRequest;
	if (typeof slug !== "string" || !DRAFT.test(slug))
		return new Response("drafts/<name> slug required", { status: 400 });
	if (source !== undefined && typeof source !== "string")
		return new Response("source must be a string", { status: 400 });
	const file = resolveDocument(slug);
	const started = Date.now();
	const current = await readFile(file, "utf8").catch(() => null);
	const changed = source !== undefined && source !== current;
	if (changed) await writeAtomic(file, source);
	else if (current === null)
		return new Response("no such post", { status: 404 });
	invalidateSession(slug);
	const { disk, synced, stored, retouches } = await waitForStore(slug, file);
	const compiled = await invalidateDocument(file);
	return Response.json(
		{
			revision: revisionOf(disk),
			changed,
			overwritten: source !== undefined && disk !== source,
			waitedMs: Date.now() - started,
			retouches,
			staleModules: compiled.stale,
			...(synced ? {} : { stored, expected: contentDigest(disk) }),
		},
		{ status: synced ? 200 : 504 },
	);
};
