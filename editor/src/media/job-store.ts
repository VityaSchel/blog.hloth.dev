export const JOBS_KEY = "postkit:upload-jobs";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const sessionStore = (): Store | null => {
	try {
		return globalThis.sessionStorage ?? null;
	} catch {
		return null;
	}
};

const read = (store: Store | null): string[] => {
	try {
		const ids = JSON.parse(store?.getItem(JOBS_KEY) ?? "[]");
		return Array.isArray(ids)
			? ids.filter((id): id is string => typeof id === "string")
			: [];
	} catch {
		return [];
	}
};

const write = (store: Store | null, ids: string[]) => {
	try {
		if (ids.length) store?.setItem(JOBS_KEY, JSON.stringify(ids));
		else store?.removeItem(JOBS_KEY);
	} catch {
		return;
	}
};

export const createJobStore = (store: () => Store | null = sessionStore) => {
	let swept = false;
	const remember = (job: string) => {
		const ids = read(store());
		if (!ids.includes(job)) write(store(), [...ids, job]);
	};
	const forget = (job: string) =>
		write(
			store(),
			read(store()).filter((id) => id !== job),
		);
	const cancelOrphans = (cancel: (job: string) => unknown) => {
		if (swept) return [];
		swept = true;
		const orphans = read(store());
		write(store(), []);
		for (const job of orphans) cancel(job);
		return orphans;
	};
	return { remember, forget, cancelOrphans, list: () => read(store()) };
};

export const jobStore = createJobStore();

export const jobId = (uploadId: string, attempt: number, now = Date.now()) =>
	`${uploadId}-${attempt}-${now.toString(36)}`;
