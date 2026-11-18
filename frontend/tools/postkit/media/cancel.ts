export class Canceled extends Error {
	constructor() {
		super("canceled");
		this.name = "Canceled";
	}
}

export const throwIfAborted = (signal?: AbortSignal) => {
	if (signal?.aborted) throw new Canceled();
};

export const isCanceled = (error: unknown): error is Canceled =>
	error instanceof Canceled;
