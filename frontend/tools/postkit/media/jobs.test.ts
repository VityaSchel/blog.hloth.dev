import { describe, expect, test } from "bun:test";
import { createJobs } from "./jobs";
import { isCanceled } from "./cancel";

const deferred = () => {
	let resolve: () => void = () => {};
	const promise = new Promise<void>((done) => (resolve = done));
	return { promise, resolve };
};

describe("upload jobs", () => {
	test("report phases in order and finish done", async () => {
		const jobs = createJobs();
		const gate = deferred();
		const result = jobs.run("a", async ({ report }) => {
			report({
				phase: "converting",
				route: "hdr",
				done: 1,
				total: 3,
				step: "1360 px",
			});
			await gate.promise;
			return 42;
		});
		const converting = await jobs.wait("a", 1, 1000);
		expect(converting?.phase).toBe("converting");
		expect(converting?.progress).toMatchObject({ done: 1, total: 3 });
		gate.resolve();
		expect(await result).toBe(42);
		expect(jobs.get("a")?.phase).toBe("done");
	});

	test("run one at a time and tell queued jobs how many are ahead", async () => {
		const jobs = createJobs({ concurrency: 1 });
		const first = deferred();
		const running = jobs.run("first", () => first.promise);
		const second = jobs.run("second", async () => "two");
		const third = jobs.run("third", async () => "three");
		await Bun.sleep(5);
		expect(jobs.get("first")?.phase).toBe("probing");
		expect(jobs.get("second")).toMatchObject({ phase: "queued", ahead: 1 });
		expect(jobs.get("third")).toMatchObject({ phase: "queued", ahead: 2 });
		first.resolve();
		await running;
		expect(await second).toBe("two");
		expect(await third).toBe("three");
	});

	test("cancel aborts the running task's signal and settles canceled", async () => {
		const jobs = createJobs();
		let aborted = false;
		const result = jobs.run(
			"c",
			({ signal }) =>
				new Promise((_, reject) =>
					signal.addEventListener("abort", () => {
						aborted = true;
						reject(new Error("killed"));
					}),
				),
		);
		await Bun.sleep(5);
		expect(jobs.cancel("c")).toBe(true);
		const error = await result.catch((reason: unknown) => reason);
		expect(aborted).toBe(true);
		expect(isCanceled(error)).toBe(true);
		expect(jobs.get("c")?.phase).toBe("canceled");
	});

	test("a canceled queued job never starts", async () => {
		const jobs = createJobs();
		const first = deferred();
		const running = jobs.run("first", () => first.promise);
		let started = false;
		const queued = jobs.run("queued", async () => {
			started = true;
		});
		jobs.cancel("queued");
		expect(jobs.get("queued")?.phase).toBe("canceled");
		first.resolve();
		await running;
		expect(isCanceled(await queued.catch((error: unknown) => error))).toBe(
			true,
		);
		expect(started).toBe(false);
	});

	test("a failing task settles failed and keeps its error", async () => {
		const jobs = createJobs();
		const error = await jobs
			.run("f", async () => {
				throw new Error("avifenc exited 1");
			})
			.catch((reason: unknown) => reason);
		expect((error as Error).message).toBe("avifenc exited 1");
		expect(jobs.get("f")?.phase).toBe("failed");
	});

	test("wait resolves on timeout with the current snapshot, or null when unknown", async () => {
		const jobs = createJobs();
		const gate = deferred();
		const result = jobs.run("w", () => gate.promise);
		await Bun.sleep(5);
		const revision = jobs.get("w")!.revision;
		const snapshot = await jobs.wait("w", revision, 20);
		expect(snapshot?.revision).toBe(revision);
		expect(await jobs.wait("missing", 0, 20)).toBeNull();
		gate.resolve();
		await result;
	});
});
