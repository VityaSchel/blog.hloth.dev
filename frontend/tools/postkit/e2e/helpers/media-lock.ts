import { expect, test, type Page, type Request } from "@playwright/test";
import type { JobStatus } from "blog.hloth.dev-editor/src/media/protocol";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { baseRoot } from "./paths";

const LOCK = path.join(baseRoot, "locks", "media-queue");
const SETTLED = /^(canceled|failed|done|gone)$/;
const JOB_FIELD = /name="job"\r\n\r\n([\w-]{1,64})\r\n/;

const alive = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

const owner = async () => Number(await readFile(LOCK, "utf8").catch(() => ""));

const tryLock = async () => {
	await mkdir(path.dirname(LOCK), { recursive: true });
	try {
		await writeFile(LOCK, String(process.pid), { flag: "wx" });
		return true;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
	}
	const holder = await owner();
	if (holder > 0 && holder !== process.pid && !alive(holder))
		await rm(LOCK, { force: true });
	return holder === process.pid;
};

export const jobSettled = (page: Page, job: string) =>
	expect
		.poll(
			async () => {
				const answer = await page.request.get(
					`/_editor/media?job=${encodeURIComponent(job)}&after=-1`,
				);
				return answer.ok()
					? ((await answer.json()) as JobStatus).phase
					: "gone";
			},
			{ timeout: 120_000 },
		)
		.toMatch(SETTLED);

const jobOf = (request: Request) =>
	request.method() === "POST" &&
	new URL(request.url()).pathname === "/_editor/media"
		? JOB_FIELD.exec(request.postDataBuffer()?.toString("latin1") ?? "")?.[1]
		: undefined;

export const holdMediaQueue = () => {
	const jobs = new Set<string>();
	test.beforeEach(async ({ page }) => {
		await expect
			.poll(tryLock, { timeout: 0, intervals: [100, 250, 500] })
			.toBe(true);
		jobs.clear();
		page.on("request", (request) => {
			const job = jobOf(request);
			if (job) jobs.add(job);
		});
	});
	test.afterEach(async ({ page }) => {
		for (const job of jobs) await jobSettled(page, job);
		if ((await owner()) === process.pid) await rm(LOCK, { force: true });
	});
};

export const clearLocks = () =>
	rm(path.dirname(LOCK), { recursive: true, force: true });
