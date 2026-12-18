import { access, mkdir } from "node:fs/promises";
import path from "node:path";
import { resolveEmbed } from "$lib/embed/services";
import {
	embedEntryName,
	linkEntryName,
	previewFetcher,
	type PreviewFetch,
} from "$lib/embed/preview-fetch";
import type { PreviewTarget } from "blog.hloth.dev-editor/src/previews/targets";
import type { PreviewResult } from "blog.hloth.dev-editor/src/api";
import { previewCause } from "./preview-cause";

export const PREVIEWS = path.resolve(process.cwd(), "src/content/previews");

const running = new Map<string, Promise<PreviewResult>>();

export const previewEntryName = (target: PreviewTarget) => {
	if (target.name === "RichLink") return linkEntryName(target.url);
	const key = resolveEmbed(target.url, undefined, null).preview;
	return key ? embedEntryName(key) : null;
};

const jobOf = (target: PreviewTarget, out: string, fetcher: PreviewFetch) => {
	const jobs = previewFetcher(out, fetcher);
	if (target.name === "RichLink") return jobs.link(target.url);
	const embed = resolveEmbed(target.url, undefined, null);
	return embed.preview && jobs.embed(embed.preview, target.url, embed.link);
};

const saved = (file: string) =>
	access(file).then(
		() => true,
		() => false,
	);

const run = async (
	job: { run: () => Promise<void> },
	out: string,
	url: string,
): Promise<PreviewResult> => {
	try {
		await mkdir(out, { recursive: true });
		await job.run();
		return { status: "fetched" };
	} catch (error) {
		return { status: "failed", message: previewCause(error, url) };
	}
};

export const ensurePreview = async (
	target: PreviewTarget,
	fetcher: PreviewFetch,
	out = PREVIEWS,
): Promise<PreviewResult> => {
	const job = jobOf(target, out, fetcher);
	if (!job) return { status: "none" };
	const file = path.join(out, job.name);
	const current = running.get(file);
	if (current) return current;
	if (await saved(file)) return { status: "present" };
	const joined = running.get(file);
	if (joined) return joined;
	const started = run(job, out, target.url).finally(() => running.delete(file));
	running.set(file, started);
	return started;
};
