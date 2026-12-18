import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execute } from "./execute";
import type { HdrPlan } from "./plan";

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-execute-"));

afterAll(() => rm(workspace, { recursive: true, force: true }));

test("a failed encode leaves an earlier upload of the same content in the post", async () => {
	const post = path.join(workspace, "post");
	const staging = path.join(workspace, "staging");
	await mkdir(post, { recursive: true });
	await writeFile(path.join(post, "abc.avif"), "earlier");
	await writeFile(path.join(workspace, "source.png"), "source");
	const failing = execute(
		{
			kind: "still",
			output: path.join(staging, "abc.avif"),
			commands: [["false"], ["false"]],
		},
		path.join(workspace, "source.png"),
		{
			quarantineDirectory: path.join(workspace, "originals"),
			publishDirectory: post,
		},
	);
	expect(await failing.catch((error: unknown) => error)).toBeInstanceOf(Error);
	expect(await readdir(post)).toEqual(["abc.avif"]);
	expect(await Bun.file(path.join(post, "abc.avif")).text()).toBe("earlier");
});

describe("HDR widths", () => {
	const sh = (script: string) => ["sh", "-c", script];

	const setUp = async (name: string) => {
		const root = path.join(workspace, name);
		const staging = path.join(root, "staging");
		const post = path.join(root, "post");
		const source = path.join(root, "source.jpg");
		await mkdir(post, { recursive: true });
		await writeFile(source, "source");
		const [original, small, medium] = [
			"abc.avif",
			"abc-680w.avif",
			"abc-1360w.avif",
		].map((file) => path.join(staging, file));
		const scratch = path.join(staging, "scratch");
		const hdrPlan = (jobs: string[][][]): HdrPlan => ({
			kind: "hdr",
			output: original,
			outputs: [original, small, medium],
			scratch,
			jobs,
			headroom: { stops: 2, exact: false },
		});
		const run = (jobs: string[][][]) =>
			execute(hdrPlan(jobs), source, {
				quarantineDirectory: path.join(root, "originals"),
				publishDirectory: post,
				decodes: async () => undefined,
				gainMaps: async () => undefined,
			});
		return {
			root,
			staging,
			post,
			source,
			scratch,
			original,
			small,
			medium,
			run,
		};
	};

	test("a failing width rejects the whole ingest and leaves no output files", async () => {
		const {
			root,
			staging,
			post,
			source,
			scratch,
			original,
			small,
			medium,
			run,
		} = await setUp("hdr-failing");
		const lateStep = path.join(root, "late-step");
		const failing = run([
			[sh(`printf small > ${small}`)],
			[
				sh(
					`printf partial > ${medium}; printf x > ${scratch}/m.png; sleep 0.1; exit 3`,
				),
			],
			[sh(`sleep 0.5; printf late > ${original}`), sh(`touch ${lateStep}`)],
		]);
		const error = await failing.catch((reason: unknown) => reason);
		expect(error).toBeInstanceOf(Error);
		expect((error as Error).message).toContain("exited 3");
		await Bun.sleep(700);
		expect(existsSync(staging) ? await readdir(staging) : []).toEqual([]);
		expect(await readdir(post)).toEqual([]);
		expect(existsSync(lateStep)).toBe(false);
		expect(existsSync(source)).toBe(true);
		expect(existsSync(path.join(root, "originals"))).toBe(false);
	});

	test("widths run concurrently and publish in plan order", async () => {
		const { post, scratch, original, small, medium, run } =
			await setUp("hdr-concurrent");
		const flags = ["a", "b", "c"].map((flag) => path.join(scratch, flag));
		const allFlags = flags.map((flag) => `[ -f ${flag} ]`).join(" && ");
		const barrier = (flag: string, output: string, delay: number) =>
			sh(
				`touch ${flag}; for i in $(seq 40); do ${allFlags} && break; sleep 0.05; done; ${allFlags} && sleep ${delay} && printf ${path.basename(output)} > ${output}`,
			);
		const result = await run([
			[barrier(flags[0], small, 0.2)],
			[barrier(flags[1], medium, 0.1)],
			[barrier(flags[2], original, 0)],
		]);
		const published = ["abc.avif", "abc-680w.avif", "abc-1360w.avif"].map(
			(file) => path.join(post, file),
		);
		expect(result).toEqual(published);
		for (const output of published)
			expect(await Bun.file(output).text()).toBe(path.basename(output));
		expect(existsSync(scratch)).toBe(false);
	});
});
