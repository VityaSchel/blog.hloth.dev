import { afterAll, describe, expect, mock, test } from "bun:test";
import "./dom";
import type { JobStatus } from "../src/media/protocol";
import { JOBS_KEY } from "../src/media/job-store";
import { statusText } from "../src/media/card";

mock.module("../src/media/batch-members", () => ({
	dismissFailure: () => {},
	joinBatch: () => {},
	leaveBatch: () => {},
	recordInBatch: () => {},
}));

class FakeRequest {
	static sent: FakeRequest[] = [];
	upload: { onprogress?: (event: ProgressEvent) => void } = {};
	onload?: () => void;
	onerror?: () => void;
	onabort?: () => void;
	responseText = "";
	status = 200;
	job = "";
	file: unknown;
	open() {}
	send(form: FormData) {
		this.job = String(form.get("job"));
		this.file = form.get("file");
		FakeRequest.sent.push(this);
	}
	abort() {
		this.onabort?.();
	}
	answer(body: unknown) {
		this.responseText = JSON.stringify(body);
		this.onload?.();
	}
}

const polls = new Map<string, (status: JobStatus) => void>();
const original = { fetch: globalThis.fetch, xhr: globalThis.XMLHttpRequest };
globalThis.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
globalThis.fetch = ((url: string, init?: RequestInit) => {
	if (init?.method === "DELETE")
		return Promise.resolve(Response.json({ canceled: true }));
	const job = new URL(url, "http://x").searchParams.get("job")!;
	return new Promise<Response>((resolve, reject) => {
		init?.signal?.addEventListener("abort", () => reject(new Error("abort")));
		polls.set(job, (status) => resolve(Response.json(status)));
	});
}) as typeof fetch;
afterAll(() => {
	globalThis.fetch = original.fetch;
	globalThis.XMLHttpRequest = original.xhr;
});

const { retryUpload, startUpload, uploadOf } = await import(
	"../src/media/uploads.svelte"
);

const file = (name: string) => new File(["x"], name, { type: "image/png" });
const stored = () =>
	JSON.parse(sessionStorage.getItem(JOBS_KEY) ?? "[]") as string[];
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const status = (job: string, ahead: number): JobStatus => ({
	id: job,
	revision: 1,
	phase: "queued",
	ahead,
	progress: null,
});
const ok = { status: "ok", files: ["a.avif"], identifiers: ["a"] };

describe("the upload queue", () => {
	test("a third file waits with the files ahead of it, then sends", async () => {
		FakeRequest.sent = [];
		const [one, two, three] = ["img1.png", "img2.png", "img10.png"].map(
			(name) => startUpload("post", file(name), () => {}),
		);
		expect(FakeRequest.sent).toHaveLength(2);
		const waiting = uploadOf(three.id)!.state;
		expect(waiting).toEqual({ phase: "waiting", ahead: 2 });
		expect(statusText(waiting)).toBe("Waiting · 2 ahead");
		expect(stored()).toEqual(FakeRequest.sent.map((request) => request.job));
		await tick();
		polls.get(FakeRequest.sent[0].job)!(status(FakeRequest.sent[0].job, 1));
		await tick();
		expect(uploadOf(three.id)!.state).toEqual({ phase: "waiting", ahead: 3 });
		FakeRequest.sent[0].answer(ok);
		await tick();
		expect(uploadOf(one.id)!.state.phase).toBe("done");
		expect(FakeRequest.sent).toHaveLength(3);
		expect(uploadOf(three.id)!.state.phase).toBe("uploading");
		expect(stored()).not.toContain(FakeRequest.sent[0].job);
		for (const request of FakeRequest.sent.slice(1)) request.answer(ok);
		await tick();
		expect(uploadOf(two.id)!.state.phase).toBe("done");
		expect(stored()).toEqual([]);
	});

	test("retry sends the same bytes under a new job id", async () => {
		FakeRequest.sent = [];
		const picked = file("again.png");
		const upload = startUpload("post", picked, () => {});
		const [first] = FakeRequest.sent;
		first.status = 500;
		first.responseText = "Internal Server Error";
		first.onload?.();
		await tick();
		expect(uploadOf(upload.id)!.state.phase).toBe("failed");
		retryUpload(upload.id);
		const second = FakeRequest.sent[1];
		expect(second.job).not.toBe(first.job);
		expect(second.file).toBe(picked);
		expect(stored()).toEqual([second.job]);
		second.answer(ok);
		await tick();
		expect(stored()).toEqual([]);
	});
});
