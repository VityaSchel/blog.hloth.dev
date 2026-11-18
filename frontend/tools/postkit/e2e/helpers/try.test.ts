import { afterAll, describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { checkPort, pickPort, RESERVED_PORT, tryEnv } from "./try-env";
import { cleanTryRoots, inUse } from "./try-clean";
import {
	newTryRoot,
	REAL_POST_SLUG,
	TRY_PREFIX,
	tryPostFile,
	writeMarker,
	writeTryPosts,
} from "./try-root";
import { realPostFixture } from "./paths";

const parent = await mkdtemp(path.join(tmpdir(), "postkit-try-test-"));
afterAll(() => rm(parent, { recursive: true, force: true }));

const spawnListener = (port: number) =>
	spawn(
		process.execPath,
		["-e", `require("node:net").createServer().listen(${port}, "127.0.0.1")`],
		{ detached: true, stdio: "ignore" },
	);

const waitListening = async (port: number) => {
	while (
		await pickPort(port).then(
			() => true,
			() => false,
		)
	)
		await new Promise((resolve) => setTimeout(resolve, 50));
};

const listen = (port: number) =>
	new Promise<Server>((resolve) => {
		const server = createServer();
		server.listen({ port, host: "127.0.0.1" }, () => resolve(server));
	});

describe("ports", () => {
	test.each([
		[RESERVED_PORT, /author's own dev server/],
		[80, /not a usable port/],
		[Number.NaN, /not a usable port/],
	])("checkPort(%p) throws", (port, message) => {
		expect(() => checkPort(port)).toThrow(message);
	});

	test("the default port is free, above 4700 and never 4321", async () => {
		const port = await pickPort();
		expect(port).toBeGreaterThan(4700);
		const server = await listen(port);
		const next = await pickPort();
		server.close();
		expect(next).toBeGreaterThan(port);
	});

	test("a busy --port is refused", async () => {
		const port = await pickPort();
		const server = await listen(port);
		await expect(pickPort(port)).rejects.toThrow(/already in use/);
		server.close();
	});
});

describe("environment", () => {
	test("POSTKIT_E2E stays unset and upload originals stay under the root", async () => {
		const root = newTryRoot(parent);
		const { env, originals } = await tryEnv(root, {
			POSTKIT_E2E: "1",
			POSTKIT_E2E_ROOT: "/elsewhere",
			HOME: "/Users/someone",
		});
		expect(env.POSTKIT_E2E).toBeUndefined();
		expect(env.POSTKIT_E2E_ROOT).toBeUndefined();
		expect(env.POSTKIT_TRY).toBe("1");
		expect(path.relative(root, originals).startsWith("..")).toBe(false);
		expect(originals).not.toContain("/Users/someone");
	});
});

describe("roots", () => {
	test("the posts land in the copy and match the frozen fixture", async () => {
		const root = newTryRoot(parent);
		const slugs = await writeTryPosts(root);
		expect(slugs).toContain(REAL_POST_SLUG);
		expect(slugs.some((slug) => slug.startsWith("drafts/gallery-"))).toBe(true);
		expect(readFileSync(tryPostFile(root), "utf8")).toBe(
			readFileSync(path.join(realPostFixture, "index.mdx"), "utf8"),
		);
		for (const name of ["blocks", "uploads", "carousel", "e2e"])
			expect(existsSync(tryPostFile(root, `drafts/${name}`))).toBe(true);
	});

	test("--clean removes stale roots and keeps a running session", async () => {
		const stale = path.join(parent, `${TRY_PREFIX}stale`);
		const running = path.join(parent, `${TRY_PREFIX}running`);
		const other = path.join(parent, "postkit-e2e-kept");
		for (const directory of [stale, running, other])
			await mkdir(directory, { recursive: true });
		await writeMarker(stale, { pid: 999_999_999, port: 4701, started: "" });
		await writeMarker(running, { pid: process.pid, port: 4702, started: "" });
		await writeFile(path.join(other, "keep"), "");
		const { removed, kept } = await cleanTryRoots(parent);
		expect(removed).toContain(stale);
		expect(kept).toEqual([running]);
		expect(existsSync(stale)).toBe(false);
		expect(existsSync(other)).toBe(true);
	});

	test("--clean stops a server whose CLI died, then removes its root", async () => {
		const own = await mkdtemp(path.join(parent, "orphans-"));
		const port = await pickPort();
		const orphan = spawnListener(port);
		const idle = spawnListener(0);
		await waitListening(port);
		const root = path.join(own, `${TRY_PREFIX}orphan`);
		const unverified = path.join(own, `${TRY_PREFIX}unverified`);
		await mkdir(root, { recursive: true });
		await mkdir(unverified, { recursive: true });
		const dead = { pid: 999_999_999, started: "", port };
		await writeMarker(root, { ...dead, server: orphan.pid });
		await writeMarker(unverified, { ...dead, server: idle.pid });
		expect(inUse(root)).toBe(true);
		const { removed, kept, stopped } = await cleanTryRoots(own);
		process.kill(-idle.pid!, "SIGTERM");
		expect(kept).toEqual([unverified]);
		expect(stopped).toEqual([root]);
		expect(removed).toEqual([root]);
		expect(existsSync(root)).toBe(false);
		expect(await pickPort(port)).toBe(port);
	});
});
