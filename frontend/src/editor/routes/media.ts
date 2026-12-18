import type { APIRoute } from "astro";
import path from "node:path";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { ingest, quarantineRoot } from "../../../tools/postkit/media";
import { importName, landedPoster } from "../../../tools/postkit/media/snippet";
import {
	createJobs,
	JOB_ID,
	type Jobs,
} from "../../../tools/postkit/media/jobs";
import { friendlyError } from "../../../tools/postkit/media/errors";
import { isCanceled } from "../../../tools/postkit/media/cancel";
import { defaultSettings } from "../../../tools/postkit/media/plan";
import { documentDirectory } from "blog.hloth.dev-editor/src/host/documents";
import {
	getSession,
	registerImport,
	registerNamedImport,
} from "blog.hloth.dev-editor/src/host/session";
import { trackUpload } from "blog.hloth.dev-editor/src/host/asset-trash";
import {
	JOB_POLL_MS,
	type UploadResponse,
} from "blog.hloth.dev-editor/src/media/protocol";

export const prerender = false;

const registry = globalThis as { postkitUploadJobs?: Jobs };
const jobs = (registry.postkitUploadJobs ??= createJobs());

const failure = (error: unknown, status = 422) => {
	const { message, detail, retry } = friendlyError(error);
	const body: UploadResponse = {
		status: "error",
		message,
		detail,
		retry,
		...(isCanceled(error) ? { canceled: true } : {}),
	};
	return Response.json(body, { status: isCanceled(error) ? 499 : status });
};

const jobOf = (url: URL) => {
	const id = url.searchParams.get("job") ?? "";
	return JOB_ID.test(id) ? id : null;
};

const EXTENSION = /^\.[a-z0-9]{1,10}$/;

const stagingName = (name: string) => {
	const extension = path.extname(path.basename(name)).toLowerCase();
	return `upload${EXTENSION.test(extension) ? extension : ""}`;
};

const convert = async (slug: string, file: File, job: string) => {
	const staging = await mkdtemp(path.join(tmpdir(), "postkit-"));
	try {
		const directory = documentDirectory(slug);
		await getSession(slug);
		const source = path.join(staging, stagingName(file.name));
		await writeFile(source, Buffer.from(await file.arrayBuffer()));
		const result = await jobs.run(job, ({ signal, report }) =>
			ingest(source, directory, defaultSettings, quarantineRoot, {
				signal,
				onProgress: report,
			}),
		);
		const files = result.outputs.map((output) => path.basename(output));
		trackUpload(directory, files);
		const identifier = await registerImport(
			slug,
			importName(result.plan),
			files[0],
		);
		const identifiers = [identifier];
		if (result.plan.kind === "video")
			identifiers.push(
				await registerImport(slug, `${identifier}Hvc1`, files[1]),
			);
		const poster = landedPoster(result.plan, result.outputs);
		if (poster)
			identifiers.push(
				await registerNamedImport(slug, `${identifier}Poster`, poster),
			);
		const body: UploadResponse = {
			status: "ok",
			files,
			identifiers,
			...(result.headroom === undefined
				? {}
				: { hdr: { headroom: result.headroom } }),
		};
		return Response.json(body);
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
};

export const POST: APIRoute = async ({ request }) => {
	const form = await request.formData();
	const slug = form.get("slug");
	const file = form.get("file");
	const requested = form.get("job");
	if (!(file instanceof File))
		return Response.json({ status: "no-file" }, { status: 400 });
	if (typeof slug !== "string")
		return Response.json(
			{ status: "error", message: "slug required" },
			{ status: 400 },
		);
	const job =
		typeof requested === "string" && JOB_ID.test(requested)
			? requested
			: crypto.randomUUID();
	try {
		return await convert(slug, file, job);
	} catch (error) {
		return failure(error);
	}
};

export const GET: APIRoute = async ({ url }) => {
	const job = jobOf(url);
	if (!job) return Response.json({ status: "unknown" }, { status: 400 });
	const after = Number(url.searchParams.get("after") ?? -1);
	const status = await jobs.wait(job, after, JOB_POLL_MS);
	return status
		? Response.json(status)
		: Response.json({ status: "unknown" }, { status: 404 });
};

export const DELETE: APIRoute = ({ url }) => {
	const job = jobOf(url);
	return Response.json({ canceled: job ? jobs.cancel(job) : false });
};
