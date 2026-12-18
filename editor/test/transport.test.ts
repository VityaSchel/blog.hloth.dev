import { afterAll, describe, expect, test } from "bun:test";
import { createSlots, sendersAhead, SEND_LIMIT } from "../src/media/slots";
import { createJobStore, JOBS_KEY, jobId } from "../src/media/job-store";
import { cancelJob } from "../src/media/transport";

const slotRun = () => {
	const slots = createSlots();
	const started: string[] = [];
	const done: Record<string, () => void> = {};
	const report: Record<string, (ahead: number) => void> = {};
	const ahead: Record<string, number> = {};
	const leave: Record<string, () => void> = {};
	const send = (name: string) =>
		(leave[name] = slots.take(
			(finish, tell) => {
				started.push(name);
				done[name] = finish;
				report[name] = tell;
			},
			(count) => (ahead[name] = count),
		));
	return { started, done, report, ahead, leave, send };
};

const memoryStore = () => {
	const data = new Map<string, string>();
	return {
		data,
		getItem: (key: string) => data.get(key) ?? null,
		setItem: (key: string, value: string) => void data.set(key, value),
		removeItem: (key: string) => void data.delete(key),
	};
};

describe("client send slots", () => {
	test("two senders at most, the rest wait in order", () => {
		const run = slotRun();
		for (const name of ["a", "b", "c", "d"]) run.send(name);
		expect(SEND_LIMIT).toBe(2);
		expect(run.started).toEqual(["a", "b"]);
		run.done.a();
		expect(run.started).toEqual(["a", "b", "c"]);
		run.done.b();
		run.done.c();
		expect(run.started).toEqual(["a", "b", "c", "d"]);
	});

	test("a waiting file counts the files ahead of it in the client queue", () => {
		const run = slotRun();
		for (const name of ["a", "b", "c", "d"]) run.send(name);
		expect(run.ahead).toEqual({ c: 2, d: 3 });
		run.done.a();
		expect(run.ahead.d).toBe(2);
		run.leave.d();
		run.send("e");
		expect(run.ahead.e).toBe(2);
	});

	test("the server's ahead adds jobs from elsewhere, never our own twice", () => {
		const run = slotRun();
		for (const name of ["a", "b", "c"]) run.send(name);
		run.report.a(1);
		expect(run.ahead.c).toBe(3);
		run.report.a(0);
		run.report.b(1);
		expect(run.ahead.c).toBe(2);
		run.report.a(1);
		run.report.b(2);
		expect(run.ahead.c).toBe(3);
	});

	test.each([
		[[], 0],
		[[{ ahead: 0, onServer: false }], 1],
		[[{ ahead: 3, onServer: true }], 4],
		[
			[
				{ ahead: 0, onServer: true },
				{ ahead: 1, onServer: true },
			],
			2,
		],
		[
			[
				{ ahead: 2, onServer: true },
				{ ahead: 0, onServer: false },
			],
			4,
		],
	])("senders %j put %d ahead of the first waiting file", (senders, n) => {
		expect(sendersAhead(senders)).toBe(n);
	});
});

describe("working job ids in sessionStorage", () => {
	test("remembered while working, forgotten when answered", () => {
		const store = memoryStore();
		const jobs = createJobStore(() => store);
		jobs.remember("upload-1-1-x");
		jobs.remember("upload-2-1-x");
		jobs.remember("upload-2-1-x");
		expect(JSON.parse(store.data.get(JOBS_KEY)!)).toEqual([
			"upload-1-1-x",
			"upload-2-1-x",
		]);
		jobs.forget("upload-1-1-x");
		jobs.forget("upload-2-1-x");
		expect(store.data.has(JOBS_KEY)).toBe(false);
	});

	test("a blocked or broken storage never throws", () => {
		const broken = {
			getItem: () => {
				throw new Error("SecurityError");
			},
			setItem: () => {
				throw new Error("QuotaExceededError");
			},
			removeItem: () => {
				throw new Error("SecurityError");
			},
		};
		for (const store of [() => broken, () => null]) {
			const jobs = createJobStore(store);
			expect(() => jobs.remember("upload-1-1-x")).not.toThrow();
			expect(() => jobs.forget("upload-1-1-x")).not.toThrow();
			expect(jobs.cancelOrphans(() => {})).toEqual([]);
		}
		const garbage = memoryStore();
		garbage.data.set(JOBS_KEY, "{not json");
		expect(createJobStore(() => garbage).list()).toEqual([]);
		garbage.data.set(JOBS_KEY, JSON.stringify(["ok", 4, null]));
		expect(createJobStore(() => garbage).list()).toEqual(["ok"]);
	});

	test("retry gets a new job id", () => {
		expect(jobId("upload-3", 1, 99)).not.toBe(jobId("upload-3", 2, 99));
		expect(jobId("upload-3", 2, 99)).toMatch(/^[\w-]{1,64}$/);
	});
});

describe("orphans on load", () => {
	const original = globalThis.fetch;
	afterAll(() => {
		globalThis.fetch = original;
	});

	test("each stored job id gets a DELETE once, and the list is cleared", async () => {
		const sent: { url: string; method?: string; keepalive?: boolean }[] = [];
		globalThis.fetch = (async (url: string, init?: RequestInit) => {
			sent.push({ url, method: init?.method, keepalive: init?.keepalive });
			return Response.json({ canceled: true });
		}) as typeof fetch;
		const store = memoryStore();
		store.data.set(JOBS_KEY, JSON.stringify(["upload-1-1-a", "upload-2-3-b"]));
		const jobs = createJobStore(() => store);
		expect(jobs.cancelOrphans(cancelJob)).toEqual([
			"upload-1-1-a",
			"upload-2-3-b",
		]);
		expect(jobs.cancelOrphans(cancelJob)).toEqual([]);
		await Promise.resolve();
		expect(sent).toEqual([
			{
				url: "/_editor/media?job=upload-1-1-a",
				method: "DELETE",
				keepalive: true,
			},
			{
				url: "/_editor/media?job=upload-2-3-b",
				method: "DELETE",
				keepalive: true,
			},
		]);
		expect(store.data.has(JOBS_KEY)).toBe(false);
	});
});
