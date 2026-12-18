import type { APIRoute } from "astro";
import path from "node:path";
import { originalsRoot } from "../../../tools/postkit/media";
import {
	frameAt,
	frameTimes,
	millisecondsOf,
	posterFromFrame,
	posterMilliseconds,
	storedUpload,
} from "../../../tools/postkit/media/frame";
import { Rejected } from "../../../tools/postkit/media/progress";
import { stemOf } from "../../../tools/postkit/media/original";
import {
	createJobs,
	JOB_ID,
	type Jobs,
} from "../../../tools/postkit/media/jobs";
import { friendlyError } from "../../../tools/postkit/media/errors";
import { isCanceled } from "../../../tools/postkit/media/cancel";
import { documentDirectory } from "blog.hloth.dev-editor/src/host/documents";
import { importBindings } from "blog.hloth.dev-editor/src/host/bindings";
import { registerSharedImport } from "blog.hloth.dev-editor/src/host/session";
import {
	resolveAsset,
	trackUpload,
} from "blog.hloth.dev-editor/src/host/asset-trash";
import type { UploadResponse } from "blog.hloth.dev-editor/src/media/protocol";
import type { FrameList } from "blog.hloth.dev-editor/src/media/frame-client";

export const prerender = false;

const registry = globalThis as { postkitUploadJobs?: Jobs };
const jobs = (registry.postkitUploadJobs ??= createJobs());

const located = async (slug: string, src: string, poster: string | null) => {
	const bindings = await importBindings(slug);
	const specifier = bindings.get(src)?.split("?")[0];
	const stem = specifier?.startsWith("./") ? stemOf(specifier) : null;
	const directory = documentDirectory(slug);
	const webm = specifier && stem ? resolveAsset(directory, specifier) : null;
	if (!webm || !stem)
		throw new Rejected("This video has no file next to the post.");
	const current = poster ? (bindings.get(poster) ?? null) : null;
	return {
		directory,
		stem,
		webm,
		upload: await storedUpload(originalsRoot(), path.basename(directory), stem),
		current,
		milliseconds: current ? posterMilliseconds(stem, current) : null,
	};
};

const failure = (error: unknown) => {
	const { message, detail, retry } = friendlyError(error);
	const body: UploadResponse = {
		status: "error",
		message,
		detail,
		retry,
		...(isCanceled(error) ? { canceled: true } : {}),
	};
	return Response.json(body, { status: isCanceled(error) ? 499 : 422 });
};

export const GET: APIRoute = async ({ url }) => {
	const slug = url.searchParams.get("slug");
	const src = url.searchParams.get("src");
	if (!slug || !src)
		return Response.json(
			{ status: "error", message: "slug and src required" },
			{
				status: 400,
			},
		);
	try {
		const place = await located(slug, src, url.searchParams.get("poster"));
		const times = await frameTimes(place.webm);
		const body: FrameList = {
			status: "ok",
			times,
			current:
				place.milliseconds === null
					? null
					: frameAt(times, (place.milliseconds + 0.5) / 1000),
			stored: place.upload !== null,
		};
		return Response.json(body);
	} catch (error) {
		return failure(error);
	}
};

const choose = async (
	slug: string,
	src: string,
	poster: string | null,
	index: number,
	job: string,
) => {
	const place = await located(slug, src, poster);
	const result = await jobs.run(job, async ({ signal, report }) => {
		const times = await frameTimes(place.webm, signal);
		if (place.milliseconds === millisecondsOf(times, index)) return null;
		return posterFromFrame({ ...place, index, signal, onProgress: report });
	});
	if (!result && poster && place.current)
		return { files: [path.basename(place.current)], identifiers: [poster] };
	if (!result) throw new Rejected("That frame is already the poster.");
	trackUpload(place.directory, [result.file]);
	const identifier = await registerSharedImport(
		slug,
		`${src}Poster`,
		result.file,
	);
	console.info(
		`postkit: poster ${result.file} from frame ${index + 1} of the ${result.from}${result.hdr ? " (HDR)" : ""}`,
	);
	return { files: [result.file], identifiers: [identifier] };
};

export const POST: APIRoute = async ({ request }) => {
	const form = await request.formData();
	const [slug, src, poster, frame, requested] = [
		"slug",
		"src",
		"poster",
		"frame",
		"job",
	].map((key) => form.get(key));
	const index = Number(frame);
	if (typeof slug !== "string" || typeof src !== "string")
		return failure(new Rejected("slug and src required"));
	const job =
		typeof requested === "string" && JOB_ID.test(requested)
			? requested
			: crypto.randomUUID();
	try {
		const chosen = await choose(
			slug,
			src,
			typeof poster === "string" && poster ? poster : null,
			index,
			job,
		);
		return Response.json({ status: "ok", ...chosen } satisfies UploadResponse);
	} catch (error) {
		return failure(error);
	}
};
