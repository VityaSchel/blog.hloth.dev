import {
	JOB_POLL_MS,
	type JobStatus,
	type UploadFailure,
	type UploadResponse,
	type UploadSuccess,
} from "../media/protocol";

export type Clock = {
	setTimeout: (run: () => void, ms: number) => unknown;
	clearTimeout: (handle: unknown) => void;
};

export const windowClock: Clock = {
	setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
	clearTimeout: (handle) =>
		globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

type Poll = {
	after: number;
	resolve: (status: JobStatus) => void;
	timer?: unknown;
};

type Job = {
	id: string;
	file?: File;
	history: JobStatus[];
	polls: Poll[];
	answer?: (response: UploadResponse) => void;
	onprogress?: (loaded: number, total: number) => void;
	response?: UploadResponse;
	deleted: boolean;
};

export type StatusStep = Partial<Omit<JobStatus, "id" | "revision">>;

const QUEUED: Omit<JobStatus, "id" | "revision"> = {
	phase: "queued",
	ahead: 0,
	progress: null,
};

const OK: Omit<UploadSuccess, "status"> = {
	files: ["./gallery.avif"],
	identifiers: ["galleryImage"],
};

const CANCELED: UploadFailure = {
	status: "error",
	message: "Upload canceled.",
	canceled: true,
};

export const createFakeMedia = (clock: Clock = windowClock) => {
	const jobs = new Map<string, Job>();
	let silent = false;

	const job = (id: string) => {
		const existing = jobs.get(id);
		if (existing) return existing;
		const created: Job = {
			id,
			history: [{ id, revision: 0, ...QUEUED }],
			polls: [],
			deleted: false,
		};
		jobs.set(id, created);
		return created;
	};

	const latest = (entry: Job) => entry.history[entry.history.length - 1];
	const next = (entry: Job, after: number) =>
		entry.history.find((status) => status.revision > after);

	const settle = (entry: Job, poll: Poll, status: JobStatus) => {
		clock.clearTimeout(poll.timer);
		entry.polls = entry.polls.filter((item) => item !== poll);
		poll.resolve(status);
	};

	const heartbeat = (entry: Job, poll: Poll) => {
		poll.timer = clock.setTimeout(
			() => settle(entry, poll, latest(entry)),
			JOB_POLL_MS,
		);
	};

	const release = (entry: Job) => {
		if (silent) return;
		for (const poll of [...entry.polls]) {
			const status = next(entry, poll.after);
			if (status) settle(entry, poll, status);
		}
	};

	const respond = (entry: Job, response: UploadResponse) => {
		entry.response = response;
		entry.answer?.(response);
	};

	const step = (id: string, status: StatusStep) => {
		const entry = job(id);
		const previous = latest(entry);
		entry.history.push({
			...previous,
			...status,
			id,
			revision: previous.revision + 1,
		});
		release(entry);
	};

	return {
		post(
			id: string,
			file: File | undefined,
			answer: Job["answer"],
			onprogress?: Job["onprogress"],
		) {
			const entry = job(id);
			entry.file = file;
			entry.answer = answer;
			entry.onprogress = onprogress;
			if (entry.response) answer?.(entry.response);
		},
		poll(id: string, after: number) {
			const entry = job(id);
			return new Promise<JobStatus>((resolve) => {
				const poll: Poll = { after, resolve };
				entry.polls.push(poll);
				if (silent) return;
				const status = next(entry, after);
				if (status) settle(entry, poll, status);
				else heartbeat(entry, poll);
			});
		},
		remove(id: string) {
			job(id).deleted = true;
		},
		jobs: () => [...jobs.keys()],
		deleted: () => [...jobs.values()].filter((entry) => entry.deleted).length,
		held: (id: string) => jobs.get(id)?.polls.length ?? 0,
		fileName: (id: string) => jobs.get(id)?.file?.name ?? null,
		step,
		sent(id: string, loaded: number, total: number) {
			jobs.get(id)?.onprogress?.(loaded, total);
		},
		fail(id: string, response: Partial<UploadFailure> = {}) {
			respond(job(id), {
				message: "The conversion failed.",
				...response,
				status: "error",
			});
		},
		finish(id: string, result: Partial<UploadSuccess> = {}) {
			respond(job(id), { ...OK, ...result, status: "ok" });
		},
		cancelAck(id: string) {
			const entry = job(id);
			step(id, { phase: "canceled", progress: null });
			if (!entry.response) respond(entry, CANCELED);
		},
		silence(ms: number) {
			silent = true;
			for (const entry of jobs.values())
				for (const poll of entry.polls) clock.clearTimeout(poll.timer);
			clock.setTimeout(() => {
				silent = false;
				for (const entry of jobs.values()) {
					release(entry);
					for (const poll of entry.polls) heartbeat(entry, poll);
				}
			}, ms);
		},
	};
};

export type FakeMedia = ReturnType<typeof createFakeMedia>;
