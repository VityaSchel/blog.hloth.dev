import { Canceled } from "./cancel";
import type { IngestProgress } from "./progress";

export type JobPhase =
	| "queued"
	| IngestProgress["phase"]
	| "done"
	| "failed"
	| "canceled";

export type JobSnapshot = {
	id: string;
	revision: number;
	phase: JobPhase;
	ahead: number;
	progress: IngestProgress | null;
};

type Job = {
	id: string;
	revision: number;
	phase: JobPhase;
	progress: IngestProgress | null;
	controller: AbortController;
	waiters: Set<() => void>;
	started: boolean;
};

type Task<T> = (context: {
	signal: AbortSignal;
	report: (progress: IngestProgress) => void;
}) => Promise<T>;

export const JOB_ID = /^[\w-]{1,64}$/;

export const createJobs = ({ concurrency = 1, retainMs = 60_000 } = {}) => {
	const jobs = new Map<string, Job>();
	const waiting: (() => void)[] = [];
	let running = 0;

	const touch = (job: Job, phase: JobPhase, progress = job.progress) => {
		job.phase = phase;
		job.progress = progress;
		job.revision += 1;
		for (const wake of [...job.waiters]) wake();
	};

	const queued = () =>
		[...jobs.values()].filter((job) => job.phase === "queued" && !job.started);

	const snapshot = (job: Job): JobSnapshot => ({
		id: job.id,
		revision: job.revision,
		phase: job.phase,
		ahead: job.phase === "queued" ? queued().indexOf(job) + running : 0,
		progress: job.progress,
	});

	const settle = (job: Job, phase: JobPhase) => {
		touch(job, phase);
		setTimeout(() => jobs.get(job.id) === job && jobs.delete(job.id), retainMs);
	};

	const slot = (job: Job) =>
		new Promise<void>((resolve) => {
			const grant = () => {
				running += 1;
				job.started = true;
				resolve();
			};
			if (running < concurrency) grant();
			else waiting.push(grant);
		});

	const release = () => {
		running -= 1;
		waiting.shift()?.();
		for (const other of queued()) touch(other, "queued");
	};

	const run = async <T>(id: string, task: Task<T>): Promise<T> => {
		const job: Job = {
			id,
			revision: 0,
			phase: "queued",
			progress: null,
			controller: new AbortController(),
			waiters: new Set(),
			started: false,
		};
		jobs.get(id)?.controller.abort();
		jobs.set(id, job);
		const { signal } = job.controller;
		await slot(job);
		try {
			if (signal.aborted) throw new Canceled();
			touch(job, "probing");
			const result = await task({
				signal,
				report: (progress) =>
					!signal.aborted && touch(job, progress.phase, progress),
			});
			if (signal.aborted) throw new Canceled();
			settle(job, "done");
			return result;
		} catch (error) {
			settle(job, signal.aborted ? "canceled" : "failed");
			throw signal.aborted ? new Canceled() : error;
		} finally {
			release();
		}
	};

	const cancel = (id: string) => {
		const job = jobs.get(id);
		if (!job) return false;
		job.controller.abort();
		if (job.phase === "queued") touch(job, "canceled");
		return true;
	};

	const wait = (id: string, after: number, timeoutMs: number) => {
		const job = jobs.get(id);
		if (!job) return Promise.resolve(null);
		if (job.revision > after) return Promise.resolve(snapshot(job));
		return new Promise<JobSnapshot>((resolve) => {
			const wake = () => job.revision > after && done();
			const done = () => {
				clearTimeout(timer);
				job.waiters.delete(wake);
				resolve(snapshot(job));
			};
			const timer = setTimeout(done, timeoutMs);
			job.waiters.add(wake);
		});
	};

	const get = (id: string) => {
		const job = jobs.get(id);
		return job ? snapshot(job) : null;
	};

	return { run, cancel, wait, get };
};

export type Jobs = ReturnType<typeof createJobs>;
