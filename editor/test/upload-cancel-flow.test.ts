import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import type { JobStatus } from "../src/media/protocol";

mock.module("../src/media/batch-members", () => ({
	dismissFailure: () => {},
	joinBatch: () => {},
	leaveBatch: () => {},
	recordInBatch: () => {},
}));

class FakeRequest {
	static last: FakeRequest;
	upload: { onprogress?: (event: ProgressEvent) => void } = {};
	onload?: () => void;
	onerror?: () => void;
	onabort?: () => void;
	responseText = "";
	aborted = false;
	constructor() {
		FakeRequest.last = this;
	}
	open() {}
	send() {}
	abort() {
		this.aborted = true;
		this.onabort?.();
	}
	progress(loaded: number, total: number) {
		this.upload.onprogress?.({
			loaded,
			total,
			lengthComputable: true,
		} as ProgressEvent);
	}
	answer(body: unknown) {
		this.responseText = JSON.stringify(body);
		this.onload?.();
	}
}

const deletes: string[] = [];
const polls: ((status: JobStatus) => void)[] = [];
const original = { fetch: globalThis.fetch, xhr: globalThis.XMLHttpRequest };
globalThis.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
globalThis.fetch = ((url: string, init?: RequestInit) => {
	if (init?.method === "DELETE") {
		deletes.push(url);
		return Promise.resolve(Response.json({ canceled: true }));
	}
	return new Promise<Response>((resolve, reject) => {
		init?.signal?.addEventListener("abort", () => reject(new Error("abort")));
		polls.push((status) => resolve(Response.json(status)));
	});
}) as typeof fetch;
afterAll(() => {
	globalThis.fetch = original.fetch;
	globalThis.XMLHttpRequest = original.xhr;
});

const { cancelUpload, startUpload, uploadOf } = await import(
	"../src/media/uploads.svelte"
);

const answerPoll = async (phase: JobStatus["phase"], revision: number) => {
	await Bun.sleep(0);
	polls.shift()?.({ id: "j", revision, phase, ahead: 0, progress: null });
	await Bun.sleep(0);
};

const file = () => new File([new Uint8Array(10)], "photo.png");

beforeEach(() => {
	deletes.length = 0;
	polls.length = 0;
});

describe("cancel in the upload store", () => {
	test("while bytes upload it aborts the request and settles at once", () => {
		const done = mock(() => {});
		const upload = startUpload("drafts/x", file(), () => {});
		FakeRequest.last.progress(4, 10);
		cancelUpload(upload.id, done);
		expect(FakeRequest.last.aborted).toBe(true);
		expect(uploadOf(upload.id)?.state.phase).toBe("canceled");
		expect(done).toHaveBeenCalledTimes(1);
	});

	test("after the bytes it sends DELETE and reads canceling until the job is canceled", async () => {
		const done = mock(() => {});
		const upload = startUpload("drafts/x", file(), () => {});
		const request = FakeRequest.last;
		request.progress(10, 10);
		await answerPoll("probing", 1);
		cancelUpload(upload.id, done);
		expect(uploadOf(upload.id)?.state.phase).toBe("canceling");
		expect(deletes.length).toBe(1);
		expect(request.aborted).toBe(false);
		expect(done).not.toHaveBeenCalled();
		cancelUpload(upload.id, done);
		expect(deletes.length).toBe(1);
		await answerPoll("canceled", 2);
		expect(uploadOf(upload.id)?.state.phase).toBe("canceled");
		expect(done).toHaveBeenCalledTimes(1);
	});

	test("a result that lands while canceling is never inserted", async () => {
		const complete = mock(() => {});
		const done = mock(() => {});
		const upload = startUpload("drafts/x", file(), complete);
		FakeRequest.last.progress(10, 10);
		await answerPoll("converting", 1);
		cancelUpload(upload.id, done);
		FakeRequest.last.answer({
			status: "ok",
			files: ["a.avif"],
			identifiers: ["a"],
		});
		await Bun.sleep(0);
		expect(uploadOf(upload.id)?.state.phase).toBe("canceled");
		expect(complete).not.toHaveBeenCalled();
		expect(done).toHaveBeenCalledTimes(1);
	});
});
