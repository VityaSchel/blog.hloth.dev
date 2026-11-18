import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { locate } from "../toolchain";
import { buildSwift, cachedBinaryPath, sourceDigest } from "./build";

const workspace = await mkdtemp(path.join(tmpdir(), "postkit-swift-cache-"));
const source = path.join(workspace, "hello.swift");
const cache = path.join(workspace, "bin");

afterAll(() => rm(workspace, { recursive: true, force: true }));

describe("Swift build cache", () => {
	test("names the binary after the sha256 of its source", async () => {
		await writeFile(source, 'print("one")\n');
		const digest = await sourceDigest(source);
		expect(digest).toMatch(/^[0-9a-f]{64}$/);
		expect(await cachedBinaryPath(source, cache)).toBe(
			path.join(cache, `hello-${digest}`),
		);
	});

	test.skipIf(!locate("swiftc"))(
		"compiles once, reuses the binary, and rebuilds when the source changes",
		async () => {
			await writeFile(source, 'print("one")\n');
			const first = await buildSwift(source, cache);
			const built = (await stat(first)).mtimeMs;
			expect(await buildSwift(source, cache)).toBe(first);
			expect((await stat(first)).mtimeMs).toBe(built);
			const output = Bun.spawnSync([first]).stdout.toString();
			expect(output.trim()).toBe("one");

			await writeFile(source, 'print("two")\n');
			const second = await buildSwift(source, cache);
			expect(second).not.toBe(first);
			expect(Bun.spawnSync([second]).stdout.toString().trim()).toBe("two");
		},
		60_000,
	);

	test.skipIf(!locate("swiftc"))(
		"reports compiler errors with the swiftc output",
		async () => {
			const broken = path.join(workspace, "broken.swift");
			await writeFile(broken, 'let value: Int = "text"\n');
			const failure = await buildSwift(broken, cache).catch(String);
			expect(failure).toMatch(
				/swiftc could not build broken\.swift[\s\S]*error/,
			);
		},
		60_000,
	);
});
