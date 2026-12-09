import type { APIRoute } from "astro";
import path from "node:path";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { originalsRoot } from "../../../tools/postkit/media";
import {
	originalFacts,
	OriginalRefused,
	ORIGINAL_QUERY,
	shipOriginal,
	stemOf,
	storedOriginal,
} from "../../../tools/postkit/media/original";
import { documentDirectory } from "blog.hloth.dev-editor/src/host/documents";
import { importBindings } from "blog.hloth.dev-editor/src/host/bindings";
import { registerSharedImport } from "blog.hloth.dev-editor/src/host/session";
import {
	resolveAsset,
	trackUpload,
} from "blog.hloth.dev-editor/src/host/asset-trash";
import type {
	OriginalInfo,
	OriginalResult,
} from "blog.hloth.dev-editor/src/media/original-client";

export const prerender = false;

const EXTENSION = /^\.[a-z0-9]{1,10}$/;

const localSpecifier = async (slug: string, identifier: string | null) => {
	if (!identifier) return null;
	const specifier = (await importBindings(slug)).get(identifier);
	return specifier?.startsWith("./") ? specifier : null;
};

const storedFor = async (slug: string, src: string) => {
	const specifier = await localSpecifier(slug, src);
	const stem = specifier ? stemOf(specifier) : null;
	if (!stem) return { stem: null, stored: null };
	const post = path.basename(documentDirectory(slug));
	return { stem, stored: await storedOriginal(originalsRoot(), post, stem) };
};

const shippedFor = async (slug: string, original: string | null) => {
	const specifier = await localSpecifier(slug, original);
	return specifier
		? (resolveAsset(documentDirectory(slug), specifier.split("?")[0]) ?? null)
		: null;
};

export const GET: APIRoute = async ({ url }) => {
	const slug = url.searchParams.get("slug");
	const src = url.searchParams.get("src");
	if (!slug || !src)
		return Response.json({ status: "invalid" }, { status: 400 });
	try {
		const { stored } = await storedFor(slug, src);
		const shipped = await shippedFor(slug, url.searchParams.get("original"));
		const body: OriginalInfo = {
			stored: stored ? await originalFacts(stored) : null,
			shipped: shipped ? await originalFacts(shipped) : null,
		};
		return Response.json(body);
	} catch (error) {
		return Response.json(
			{ status: "error", message: String(error) },
			{ status: 422 },
		);
	}
};

const refuse = (message: string, status = 422) =>
	Response.json({ status: "error", message } satisfies OriginalResult, {
		status,
	});

const pickedSource = async (staging: string, file: File) => {
	const extension = path.extname(path.basename(file.name)).toLowerCase();
	const source = path.join(
		staging,
		`picked${EXTENSION.test(extension) ? extension : ""}`,
	);
	await writeFile(source, Buffer.from(await file.arrayBuffer()));
	return source;
};

const ship = async (slug: string, src: string, picked: File | null) => {
	const { stem, stored } = await storedFor(slug, src);
	if (!stem) return refuse("This image has no file next to the post.");
	const staging = await mkdtemp(path.join(tmpdir(), "postkit-picked-"));
	try {
		const source = picked ? await pickedSource(staging, picked) : stored;
		if (!source)
			return refuse(
				"No stored upload for this image. Choose the original file.",
			);
		const directory = documentDirectory(slug);
		const shipped = await shipOriginal(source, directory, stem);
		trackUpload(directory, [shipped.file]);
		const identifier = await registerSharedImport(
			slug,
			`${src}Original`,
			`${shipped.file}${ORIGINAL_QUERY}`,
		);
		return Response.json({
			status: "ok",
			identifier,
			facts: shipped.facts,
		} satisfies OriginalResult);
	} catch (error) {
		if (error instanceof OriginalRefused) return refuse(error.message);
		return refuse(error instanceof Error ? error.message : String(error), 500);
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
};

export const POST: APIRoute = async ({ request }) => {
	const form = await request.formData();
	const slug = form.get("slug");
	const src = form.get("src");
	const file = form.get("file");
	if (typeof slug !== "string" || typeof src !== "string")
		return refuse("slug and src required", 400);
	return ship(slug, src, file instanceof File ? file : null);
};
